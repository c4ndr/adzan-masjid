import { randomUUID } from 'crypto';
import { prisma } from '@/lib/db';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { deleteAttachment } from '@/lib/manajemen/attachment-storage';
import { utcDateOnly } from '@/lib/manajemen/date-utils';
import type { MemberRole, Transaction, TxDirection } from '@prisma/client';

// "Hari ini" buat kolom DATE (trxDate) — pakai getter lokal buat nentuin tanggal kalendernya,
// baru di-anchor ke UTC (lihat date-utils.ts) supaya aman dibandingkan/disimpan ke MySQL.
// JANGAN pakai `new Date()` polos di sini: itu ikut jam saat ini, dan kalau dikirim ke kolom
// DATE bisa mundur satu hari pas jam 00:00-06:59 WIB (selisih zona waktu server, UTC+7).
function todayDateOnly(): Date {
  const now = new Date();
  return utcDateOnly(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatRupiah(amount: bigint): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

// BR-02: saldo pos dana = Σ transaksi "in" approved − Σ transaksi "out" approved.
// SELALU dihitung ulang dari transaksi, tidak pernah disimpan sebagai angka yang bisa diedit.
export async function computeFundBalance(fundId: bigint): Promise<bigint> {
  const [incoming, outgoing] = await Promise.all([
    prisma.transaction.aggregate({
      where: { fundId, direction: 'in', status: 'approved' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { fundId, direction: 'out', status: 'approved' },
      _sum: { amount: true },
    }),
  ]);
  return (incoming._sum.amount ?? BigInt(0)) - (outgoing._sum.amount ?? BigInt(0));
}

// BR-14: di luar admin (TV, laporan publik), nama donatur yang tidak diizinkan publik
// tampil sebagai "Hamba Allah". Di dalam admin (Ketua/Bendahara/Sekretaris/Viewer lihat
// buku kas) nama ASLI tetap tampil — fungsi ini khusus buat permukaan PUBLIK/TV.
export function publicDonorName(donorName: string | null, donorNamePublic: boolean): string {
  if (donorNamePublic && donorName) return donorName;
  return 'Hamba Allah';
}

function startOfTodayInTz(): Date {
  // Pendekatan sederhana (server & masjid pilot sama-sama Asia/Jakarta) — kalau nanti ada
  // masjid di timezone lain, ini perlu dihitung pakai mosque.timezone yang sesungguhnya.
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// BR-13: tanggal transaksi tidak boleh di masa depan (semua peran) dan tidak boleh lebih
// dari 90 hari ke belakang (kecuali Ketua).
export function validateTrxDate(trxDate: Date, actorRole: MemberRole): string | null {
  const today = startOfTodayInTz();
  // Bandingkan tanggalnya saja (bukan jam) — "hari ini jam berapa pun" bukan "masa depan".
  const trxDay = new Date(trxDate.getFullYear(), trxDate.getMonth(), trxDate.getDate());
  if (trxDay.getTime() > today.getTime()) {
    return 'Tanggal transaksi tidak boleh di masa depan';
  }
  if (actorRole !== 'chair') {
    const ninetyDaysAgo = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
    if (trxDay.getTime() < ninetyDaysAgo.getTime()) {
      return 'Tanggal transaksi tidak boleh lebih dari 90 hari ke belakang';
    }
  }
  return null;
}

async function countActiveChairs(mosqueId: bigint, excludeUserId?: bigint): Promise<number> {
  return prisma.member.count({
    where: {
      mosqueId,
      role: 'chair',
      isActive: true,
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
    },
  });
}

// BR-05: tidak boleh menyetujui/menolak transaksi buatan sendiri. Kalau Ketua itu sendiri
// yang bikin transaksi & tidak ada Ketua lain, pesan diarahkan supaya ia menunjuk Ketua kedua.
async function assertNotSelfApproval(mosqueId: bigint, createdBy: bigint, actorUserId: bigint) {
  if (createdBy !== actorUserId) return null;
  const otherChairs = await countActiveChairs(mosqueId, actorUserId);
  if (otherChairs === 0) {
    return 'Anda tidak bisa menyetujui transaksi buatan sendiri. Masjid ini cuma punya satu Ketua — tunjuk Ketua kedua agar ada yang bisa menyetujui.';
  }
  return 'Anda tidak bisa menyetujui/menolak transaksi yang Anda buat sendiri. Minta Ketua lain untuk memproses.';
}

export type RecordResult =
  | { ok: true; transaction: { id: bigint; status: string } }
  | { ok: false; error: string };

export interface RecordTransactionInput {
  mosqueId: bigint;
  fundId: bigint;
  categoryId: bigint;
  programId?: bigint | null;
  direction: TxDirection;
  amount: bigint;
  trxDate: Date;
  description: string;
  donorName?: string | null;
  donorNamePublic?: boolean;
  createdBy: bigint;
  creatorRole: MemberRole;
  ipAddress?: string | null;
}

export async function recordTransaction(input: RecordTransactionInput): Promise<RecordResult> {
  // BR-01
  if (input.amount <= BigInt(0)) return { ok: false, error: 'Nominal harus lebih dari 0' };

  const dateError = validateTrxDate(input.trxDate, input.creatorRole);
  if (dateError) return { ok: false, error: dateError };

  const fund = await prisma.fund.findFirst({ where: { id: input.fundId, mosqueId: input.mosqueId } });
  if (!fund || !fund.isActive) return { ok: false, error: 'Pos dana tidak ditemukan atau nonaktif' };
  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, mosqueId: input.mosqueId, direction: input.direction },
  });
  if (!category || !category.isActive) return { ok: false, error: 'Kategori tidak ditemukan atau nonaktif' };

  const mosque = await prisma.mosque.findUnique({ where: { id: input.mosqueId } });
  if (!mosque) return { ok: false, error: 'Masjid tidak ditemukan' };

  if (input.programId) {
    const program = await prisma.program.findFirst({ where: { id: input.programId, mosqueId: input.mosqueId } });
    if (!program) return { ok: false, error: 'Program tidak ditemukan' };
  }

  // BR-03/BR-04
  let status: 'approved' | 'pending' = 'approved';
  if (input.direction === 'out') {
    if (input.creatorRole === 'secretary') status = 'pending';
    else if (input.amount > mosque.approvalThreshold) status = 'pending';
  }

  // BR-07: dicek SEBELUM dicatat kalau langsung approved — ditolak total, tidak dibuat baris apa pun.
  if (status === 'approved' && input.direction === 'out') {
    const balance = await computeFundBalance(input.fundId);
    if (balance - input.amount < BigInt(0)) {
      return { ok: false, error: `Saldo ${fund.name} tidak cukup. Saldo saat ini ${formatRupiah(balance)}` };
    }
  }

  const transaction = await prisma.transaction.create({
    data: {
      mosqueId: input.mosqueId,
      fundId: input.fundId,
      categoryId: input.categoryId,
      programId: input.programId || null,
      direction: input.direction,
      amount: input.amount,
      trxDate: input.trxDate,
      description: input.description,
      donorName: input.donorName || null,
      donorNamePublic: input.donorNamePublic ?? false,
      status,
      createdBy: input.createdBy,
    },
  });

  await writeAuditLog({
    mosqueId: input.mosqueId,
    userId: input.createdBy,
    action: 'transaction.created',
    entityType: 'transaction',
    entityId: transaction.id.toString(),
    after: { direction: input.direction, amount: input.amount.toString(), status },
    ipAddress: input.ipAddress,
  });

  return { ok: true, transaction: { id: transaction.id, status } };
}

export async function approveTransaction(
  transactionId: bigint,
  actorUserId: bigint,
  ipAddress?: string | null
): Promise<RecordResult> {
  const transaction = await prisma.transaction.findUnique({ where: { id: transactionId } });
  if (!transaction) return { ok: false, error: 'Transaksi tidak ditemukan' };
  if (transaction.status !== 'pending') return { ok: false, error: 'Transaksi ini sudah diproses' };

  const selfError = await assertNotSelfApproval(transaction.mosqueId, transaction.createdBy, actorUserId);
  if (selfError) return { ok: false, error: selfError };

  // Transfer dibuat sepasang (out+in) dengan transferGroupId sama — disetujui/ditolak bersamaan.
  const siblings = transaction.transferGroupId
    ? await prisma.transaction.findMany({ where: { transferGroupId: transaction.transferGroupId } })
    : [transaction];

  const outLeg = siblings.find((t) => t.direction === 'out') ?? transaction;
  if (outLeg.direction === 'out') {
    const balance = await computeFundBalance(outLeg.fundId);
    if (balance - outLeg.amount < BigInt(0)) {
      const fund = await prisma.fund.findUnique({ where: { id: outLeg.fundId } });
      const reason = `Saldo ${fund?.name ?? 'pos dana'} tidak cukup. Saldo saat ini ${formatRupiah(balance)}`;
      await prisma.$transaction(
        siblings.map((t) =>
          prisma.transaction.update({
            where: { id: t.id },
            data: { status: 'rejected', rejectionReason: reason, approvedBy: actorUserId, approvedAt: new Date() },
          })
        )
      );
      await writeAuditLog({
        mosqueId: transaction.mosqueId,
        userId: actorUserId,
        action: 'transaction.rejected',
        entityType: 'transaction',
        entityId: transaction.id.toString(),
        after: { reason },
        ipAddress,
      });
      return { ok: false, error: reason };
    }
  }

  await prisma.$transaction(
    siblings.map((t) =>
      prisma.transaction.update({
        where: { id: t.id },
        data: { status: 'approved', approvedBy: actorUserId, approvedAt: new Date() },
      })
    )
  );

  await writeAuditLog({
    mosqueId: transaction.mosqueId,
    userId: actorUserId,
    action: 'transaction.approved',
    entityType: 'transaction',
    entityId: transaction.id.toString(),
    ipAddress,
  });

  return { ok: true, transaction: { id: transaction.id, status: 'approved' } };
}

export async function rejectTransaction(
  transactionId: bigint,
  actorUserId: bigint,
  reason: string,
  ipAddress?: string | null
): Promise<RecordResult> {
  const transaction = await prisma.transaction.findUnique({ where: { id: transactionId } });
  if (!transaction) return { ok: false, error: 'Transaksi tidak ditemukan' };
  if (transaction.status !== 'pending') return { ok: false, error: 'Transaksi ini sudah diproses' };

  const selfError = await assertNotSelfApproval(transaction.mosqueId, transaction.createdBy, actorUserId);
  if (selfError) return { ok: false, error: selfError };

  const siblings = transaction.transferGroupId
    ? await prisma.transaction.findMany({ where: { transferGroupId: transaction.transferGroupId } })
    : [transaction];

  await prisma.$transaction(
    siblings.map((t) =>
      prisma.transaction.update({
        where: { id: t.id },
        data: { status: 'rejected', rejectionReason: reason, approvedBy: actorUserId, approvedAt: new Date() },
      })
    )
  );

  await writeAuditLog({
    mosqueId: transaction.mosqueId,
    userId: actorUserId,
    action: 'transaction.rejected',
    entityType: 'transaction',
    entityId: transaction.id.toString(),
    after: { reason },
    ipAddress,
  });

  return { ok: true, transaction: { id: transaction.id, status: 'rejected' } };
}

// BR-09.
export async function correctTransaction(
  originalId: bigint,
  actorUserId: bigint,
  reason: string,
  ipAddress?: string | null
): Promise<RecordResult> {
  if (reason.trim().length < 10) return { ok: false, error: 'Alasan koreksi minimal 10 karakter' };

  const original = await prisma.transaction.findUnique({ where: { id: originalId } });
  if (!original) return { ok: false, error: 'Transaksi tidak ditemukan' };
  if (original.correctionOfId) return { ok: false, error: 'Transaksi koreksi tidak bisa dikoreksi lagi' };
  if (original.isCorrected) return { ok: false, error: 'Transaksi ini sudah pernah dikoreksi' };
  if (original.status !== 'approved') {
    return { ok: false, error: 'Cuma transaksi berstatus approved yang bisa dikoreksi' };
  }

  const reverseDirection: TxDirection = original.direction === 'in' ? 'out' : 'in';

  if (reverseDirection === 'out') {
    const balance = await computeFundBalance(original.fundId);
    if (balance - original.amount < BigInt(0)) {
      const fund = await prisma.fund.findUnique({ where: { id: original.fundId } });
      return { ok: false, error: `Saldo ${fund?.name ?? 'pos dana'} tidak cukup untuk koreksi ini. Saldo saat ini ${formatRupiah(balance)}` };
    }
  }

  const koreksiCategory = await prisma.category.findFirst({
    where: { mosqueId: original.mosqueId, isSystem: true, name: 'Koreksi', direction: reverseDirection },
  });
  if (!koreksiCategory) return { ok: false, error: 'Kategori sistem "Koreksi" tidak ditemukan' };

  const [correction] = await prisma.$transaction([
    prisma.transaction.create({
      data: {
        mosqueId: original.mosqueId,
        fundId: original.fundId,
        categoryId: koreksiCategory.id,
        direction: reverseDirection,
        amount: original.amount,
        trxDate: todayDateOnly(),
        description: `Koreksi transaksi #${original.id}: ${reason.trim()}`,
        status: 'approved',
        createdBy: actorUserId,
        approvedBy: actorUserId,
        approvedAt: new Date(),
        correctionOfId: original.id,
        correctionReason: reason.trim(),
      },
    }),
    prisma.transaction.update({ where: { id: original.id }, data: { isCorrected: true } }),
  ]);

  await writeAuditLog({
    mosqueId: original.mosqueId,
    userId: actorUserId,
    action: 'transaction.corrected',
    entityType: 'transaction',
    entityId: original.id.toString(),
    after: { correctionId: correction.id.toString(), reason: reason.trim() },
    ipAddress,
  });

  return { ok: true, transaction: { id: correction.id, status: 'approved' } };
}

export type DeleteResult = { ok: true; deletedIds: string[] } | { ok: false; error: string };

// Frasa konfirmasi wajib untuk hapus permanen — di luar BR manapun di PRD, ditambah atas
// permintaan eksplisit pemilik. Dicek di sini (bukan cuma di UI) supaya endpoint API tidak
// bisa dipanggil langsung tanpa konfirmasi sadar, meski lewat alat lain.
export const HARD_DELETE_CONFIRM_PHRASE = 'HAPUS PERMANEN';

function snapshotTransaction(t: Transaction) {
  return {
    id: t.id.toString(),
    fundId: t.fundId.toString(),
    categoryId: t.categoryId.toString(),
    programId: t.programId?.toString() ?? null,
    direction: t.direction,
    amount: t.amount.toString(),
    trxDate: t.trxDate.toISOString().slice(0, 10),
    description: t.description,
    donorName: t.donorName,
    status: t.status,
    correctionOfId: t.correctionOfId?.toString() ?? null,
    transferGroupId: t.transferGroupId,
    isCorrected: t.isCorrected,
  };
}

// Mengumpulkan "satu paket" transaksi yang harus dihapus bersamaan supaya tidak menyisakan
// baris yatim: pasangan transfer (out+in, transferGroupId sama — lihat approveTransaction)
// dan transaksi koreksi anaknya (correctionOfId mengarah ke transaksi ini). TIDAK menarik ke
// arah induk koreksi (correctionOfId transaksi ini sendiri) — itu ditangani terpisah supaya
// menghapus satu koreksi tidak otomatis ikut menghapus transaksi aslinya.
async function collectTransactionDeletionBatch(startId: bigint): Promise<Transaction[]> {
  const batch = new Map<string, Transaction>();
  const queue: bigint[] = [startId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (batch.has(id.toString())) continue;
    const t = await prisma.transaction.findUnique({ where: { id } });
    if (!t) continue;
    batch.set(t.id.toString(), t);

    if (t.transferGroupId) {
      const siblings = await prisma.transaction.findMany({ where: { transferGroupId: t.transferGroupId } });
      for (const s of siblings) if (!batch.has(s.id.toString())) queue.push(s.id);
    }
    const child = await prisma.transaction.findFirst({ where: { correctionOfId: t.id } });
    if (child && !batch.has(child.id.toString())) queue.push(child.id);
  }
  return [...batch.values()];
}

// Di luar BR-09 PRD (transaksi approved cuma bisa dikoreksi, tidak dihapus) — hapus permanen
// ditambah atas permintaan eksplisit pemilik, sengaja dibatasi peran Ketua (lihat rbac.ts
// `hardDeleteTransaction`) + wajib frasa konfirmasi, dan SELALU menyimpan salinan lengkap ke
// audit log sebelum baris itu sendiri hilang — satu-satunya jejak yang tersisa setelahnya.
export async function hardDeleteTransaction(
  transactionId: bigint,
  actorUserId: bigint,
  confirmText: string,
  ipAddress?: string | null
): Promise<DeleteResult> {
  if (confirmText.trim().toUpperCase() !== HARD_DELETE_CONFIRM_PHRASE) {
    return { ok: false, error: `Ketik "${HARD_DELETE_CONFIRM_PHRASE}" untuk konfirmasi` };
  }

  const target = await prisma.transaction.findUnique({ where: { id: transactionId } });
  if (!target) return { ok: false, error: 'Transaksi tidak ditemukan' };

  const batch = await collectTransactionDeletionBatch(transactionId);
  const batchIds = batch.map((t) => t.id);

  const attachments = await prisma.transactionAttachment.findMany({ where: { transactionId: { in: batchIds } } });

  // Induk koreksi yang TIDAK ikut terhapus (koreksinya sendiri yang dihapus) — isCorrected
  // direset supaya transaksi itu bisa dikoreksi lagi kalau perlu.
  const parentIdsOutsideBatch = [
    ...new Set(
      batch
        .map((t) => t.correctionOfId)
        .filter((id): id is bigint => id !== null && !batchIds.some((b) => b === id))
        .map((id) => id.toString())
    ),
  ].map((s) => BigInt(s));

  const ops = [
    attachments.length
      ? prisma.transactionAttachment.deleteMany({ where: { id: { in: attachments.map((a) => a.id) } } })
      : null,
    // Baris koreksi (correctionOfId terisi) dihapus duluan — FK unik correctionOfId menolak
    // hapus induknya selama anak koreksinya masih ada.
    prisma.transaction.deleteMany({ where: { id: { in: batchIds }, correctionOfId: { not: null } } }),
    prisma.transaction.deleteMany({ where: { id: { in: batchIds } } }),
    parentIdsOutsideBatch.length
      ? prisma.transaction.updateMany({ where: { id: { in: parentIdsOutsideBatch } }, data: { isCorrected: false } })
      : null,
  ].filter((op): op is NonNullable<typeof op> => op !== null);

  await prisma.$transaction(ops);

  for (const a of attachments) await deleteAttachment(a.filePath);

  await writeAuditLog({
    mosqueId: target.mosqueId,
    userId: actorUserId,
    action: 'transaction.hard_deleted',
    entityType: 'transaction',
    entityId: target.id.toString(),
    before: { deletedTransactions: batch.map(snapshotTransaction) },
    ipAddress,
  });

  return { ok: true, deletedIds: batchIds.map((id) => id.toString()) };
}

// Di luar BR-12 PRD (pos dana yang sudah dipakai transaksi TIDAK PERNAH dihapus) — sama
// seperti hardDeleteTransaction, ditambah atas permintaan eksplisit pemilik. Ikut menghapus
// SEMUA transaksi pos dana ini (plus pasangan transfer & koreksinya) dan melepas tag
// program/slide TV yang menunjuk ke situ (bukan menghapus data fund/program lain yang tidak
// terkait) supaya tidak ada FK yatim.
export async function hardDeleteFund(
  fundId: bigint,
  actorUserId: bigint,
  confirmText: string,
  ipAddress?: string | null
): Promise<DeleteResult> {
  if (confirmText.trim().toUpperCase() !== HARD_DELETE_CONFIRM_PHRASE) {
    return { ok: false, error: `Ketik "${HARD_DELETE_CONFIRM_PHRASE}" untuk konfirmasi` };
  }

  const fund = await prisma.fund.findUnique({ where: { id: fundId } });
  if (!fund) return { ok: false, error: 'Pos dana tidak ditemukan' };

  const ownTransactions = await prisma.transaction.findMany({ where: { fundId } });
  const batchMap = new Map<string, Transaction>();
  for (const t of ownTransactions) {
    for (const bt of await collectTransactionDeletionBatch(t.id)) batchMap.set(bt.id.toString(), bt);
  }
  const batch = [...batchMap.values()];
  const batchIds = batch.map((t) => t.id);

  const programs = await prisma.program.findMany({ where: { fundId } });
  const programIds = programs.map((p) => p.id);

  const attachments = batchIds.length
    ? await prisma.transactionAttachment.findMany({ where: { transactionId: { in: batchIds } } })
    : [];

  const parentIdsOutsideBatch = [
    ...new Set(
      batch
        .map((t) => t.correctionOfId)
        .filter((id): id is bigint => id !== null && !batchIds.some((b) => b === id))
        .map((id) => id.toString())
    ),
  ].map((s) => BigInt(s));

  const ops = [
    programIds.length
      ? prisma.transaction.updateMany({ where: { programId: { in: programIds } }, data: { programId: null } })
      : null,
    programIds.length
      ? prisma.displaySlide.updateMany({ where: { programId: { in: programIds } }, data: { programId: null } })
      : null,
    prisma.reportLink.deleteMany({ where: { fundId } }),
    attachments.length
      ? prisma.transactionAttachment.deleteMany({ where: { id: { in: attachments.map((a) => a.id) } } })
      : null,
    batchIds.length
      ? prisma.transaction.deleteMany({ where: { id: { in: batchIds }, correctionOfId: { not: null } } })
      : null,
    batchIds.length ? prisma.transaction.deleteMany({ where: { id: { in: batchIds } } }) : null,
    parentIdsOutsideBatch.length
      ? prisma.transaction.updateMany({ where: { id: { in: parentIdsOutsideBatch } }, data: { isCorrected: false } })
      : null,
    programIds.length ? prisma.program.deleteMany({ where: { id: { in: programIds } } }) : null,
    prisma.fund.delete({ where: { id: fundId } }),
  ].filter((op): op is NonNullable<typeof op> => op !== null);

  await prisma.$transaction(ops);

  for (const a of attachments) await deleteAttachment(a.filePath);

  await writeAuditLog({
    mosqueId: fund.mosqueId,
    userId: actorUserId,
    action: 'fund.hard_deleted',
    entityType: 'fund',
    entityId: fund.id.toString(),
    before: {
      fund: { name: fund.name, type: fund.type },
      deletedTransactions: batch.map(snapshotTransaction),
      deletedPrograms: programs.map((p) => ({ id: p.id.toString(), name: p.name })),
    },
    ipAddress,
  });

  return { ok: true, deletedIds: [fundId.toString(), ...batchIds.map((id) => id.toString())] };
}

export interface TransferInput {
  mosqueId: bigint;
  fromFundId: bigint;
  toFundId: bigint;
  amount: bigint;
  trxDate: Date;
  description: string;
  reason?: string;
  actorUserId: bigint;
  actorRole: MemberRole;
  ipAddress?: string | null;
}

// BR-10 & BR-11.
export async function transferBetweenFunds(input: TransferInput): Promise<RecordResult> {
  if (input.amount <= BigInt(0)) return { ok: false, error: 'Nominal harus lebih dari 0' };
  if (input.fromFundId === input.toFundId) return { ok: false, error: 'Pos dana asal dan tujuan tidak boleh sama' };

  const dateError = validateTrxDate(input.trxDate, input.actorRole);
  if (dateError) return { ok: false, error: dateError };

  const [fromFund, toFund] = await Promise.all([
    prisma.fund.findFirst({ where: { id: input.fromFundId, mosqueId: input.mosqueId } }),
    prisma.fund.findFirst({ where: { id: input.toFundId, mosqueId: input.mosqueId } }),
  ]);
  if (!fromFund || !fromFund.isActive) return { ok: false, error: 'Pos dana asal tidak ditemukan atau nonaktif' };
  if (!toFund || !toFund.isActive) return { ok: false, error: 'Pos dana tujuan tidak ditemukan atau nonaktif' };

  const isRestrictedToOperational = fromFund.type === 'restricted' && toFund.type === 'operational';
  if (isRestrictedToOperational && !input.reason?.trim()) {
    return { ok: false, error: 'Alasan wajib diisi untuk transfer dari dana terikat ke dana operasional' };
  }

  const status: 'approved' | 'pending' = isRestrictedToOperational ? 'pending' : 'approved';

  if (status === 'approved') {
    const balance = await computeFundBalance(input.fromFundId);
    if (balance - input.amount < BigInt(0)) {
      return { ok: false, error: `Saldo ${fromFund.name} tidak cukup. Saldo saat ini ${formatRupiah(balance)}` };
    }
  }

  const [catOut, catIn] = await Promise.all([
    prisma.category.findFirst({ where: { mosqueId: input.mosqueId, isSystem: true, name: 'Transfer antar pos', direction: 'out' } }),
    prisma.category.findFirst({ where: { mosqueId: input.mosqueId, isSystem: true, name: 'Transfer antar pos', direction: 'in' } }),
  ]);
  if (!catOut || !catIn) return { ok: false, error: 'Kategori sistem "Transfer antar pos" tidak ditemukan' };

  const transferGroupId = randomUUID();
  const approvedMeta =
    status === 'approved' ? { approvedBy: input.actorUserId, approvedAt: new Date() } : {};

  const [outTx] = await prisma.$transaction([
    prisma.transaction.create({
      data: {
        mosqueId: input.mosqueId,
        fundId: input.fromFundId,
        categoryId: catOut.id,
        direction: 'out',
        amount: input.amount,
        trxDate: input.trxDate,
        description: input.description,
        status,
        createdBy: input.actorUserId,
        correctionReason: isRestrictedToOperational ? input.reason?.trim() : null,
        transferGroupId,
        ...approvedMeta,
      },
    }),
    prisma.transaction.create({
      data: {
        mosqueId: input.mosqueId,
        fundId: input.toFundId,
        categoryId: catIn.id,
        direction: 'in',
        amount: input.amount,
        trxDate: input.trxDate,
        description: input.description,
        status,
        createdBy: input.actorUserId,
        transferGroupId,
        ...approvedMeta,
      },
    }),
  ]);

  await writeAuditLog({
    mosqueId: input.mosqueId,
    userId: input.actorUserId,
    action: 'transaction.transfer_created',
    entityType: 'transaction',
    entityId: transferGroupId,
    after: { fromFundId: input.fromFundId.toString(), toFundId: input.toFundId.toString(), amount: input.amount.toString(), status },
    ipAddress: input.ipAddress,
  });

  return { ok: true, transaction: { id: outTx.id, status } };
}
