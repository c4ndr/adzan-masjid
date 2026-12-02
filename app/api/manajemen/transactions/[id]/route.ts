import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { roleCanSeeAttachments } from '@/lib/manajemen/rbac';
import { signAttachmentAccess } from '@/lib/manajemen/signed-url';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import { hardDeleteTransaction } from '@/lib/manajemen/finance';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const transaction = await prisma.transaction.findUnique({
    where: { id: BigInt(id) },
    include: {
      fund: true,
      category: true,
      creator: { select: { name: true } },
      approver: { select: { name: true } },
      attachments: true,
      correctionOf: { select: { id: true } },
    },
  });
  if (!transaction) return NextResponse.json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, transaction.mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const canSeeAttachments = roleCanSeeAttachments(guard.member.role);

  const auditLogs = await prisma.auditLog.findMany({
    where: { entityType: 'transaction', entityId: transaction.id.toString() },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
  });

  // Satu transaksi yang jadi koreksi DARI transaksi lain (correctedBy) — dicari manual
  // karena relasi self 1-1 di Prisma gampang dua arah; cukup satu query ekstra.
  const correctionChild = await prisma.transaction.findFirst({
    where: { correctionOfId: transaction.id },
    select: { id: true },
  });

  return NextResponse.json({
    transaction: {
      id: transaction.id.toString(),
      direction: transaction.direction,
      amount: transaction.amount.toString(),
      trxDate: transaction.trxDate.toISOString().slice(0, 10),
      description: transaction.description,
      donorName: transaction.donorName,
      donorNamePublic: transaction.donorNamePublic,
      status: transaction.status,
      rejectionReason: transaction.rejectionReason,
      isCorrected: transaction.isCorrected,
      correctionOfId: transaction.correctionOfId?.toString() ?? null,
      correctionChildId: correctionChild?.id.toString() ?? null,
      correctionReason: transaction.correctionReason,
      fund: { id: transaction.fund.id.toString(), name: transaction.fund.name },
      category: { id: transaction.category.id.toString(), name: transaction.category.name },
      createdByName: transaction.creator.name,
      approvedByName: transaction.approver?.name ?? null,
      canCorrect:
        guard.member.role === 'chair' || guard.member.role === 'treasurer'
          ? transaction.status === 'approved' && !transaction.isCorrected && !transaction.correctionOfId
          : false,
      attachments: canSeeAttachments
        ? transaction.attachments.map((a) => ({
            id: a.id.toString(),
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            url: `/api/manajemen/attachments/${a.id}?token=${signAttachmentAccess(a.id)}`,
          }))
        : [],
    },
    auditLogs: auditLogs.map((l) => ({
      id: l.id.toString(),
      action: l.action,
      byName: l.user?.name ?? 'Sistem',
      createdAt: l.createdAt,
    })),
  });
}

// BR-08: nominal, jenis, pos dana, dan tanggal TIDAK BISA diedit — hanya keterangan &
// kategori (lampiran diatur lewat endpoint terpisah). Setiap edit masuk audit log.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const transaction = await prisma.transaction.findUnique({ where: { id: BigInt(id) } });
  if (!transaction) return NextResponse.json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(
    user,
    transaction.mosqueId,
    transaction.direction === 'in' ? 'recordIncome' : 'recordExpense'
  );
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.description === 'string' && body.description.trim()) data.description = body.description.trim();
  if (body?.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: BigInt(body.categoryId), mosqueId: transaction.mosqueId, direction: transaction.direction },
    });
    if (!category) return NextResponse.json({ error: 'Kategori tidak valid' }, { status: 400 });
    data.categoryId = category.id;
  }

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.transaction.update({ where: { id: transaction.id }, data });

  await writeAuditLog({
    mosqueId: transaction.mosqueId,
    userId: user.id,
    action: 'transaction.edited',
    entityType: 'transaction',
    entityId: transaction.id.toString(),
    before: { description: transaction.description, categoryId: transaction.categoryId.toString() },
    after: { description: updated.description, categoryId: updated.categoryId.toString() },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

// Hapus permanen — di luar BR-09 PRD (lihat komentar hardDeleteTransaction di finance.ts),
// dibatasi peran Ketua + wajib frasa konfirmasi di body.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const transaction = await prisma.transaction.findUnique({ where: { id: BigInt(id) } });
  if (!transaction) return NextResponse.json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, transaction.mosqueId, 'hardDeleteTransaction');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const confirmText = typeof body?.confirm === 'string' ? body.confirm : '';

  const result = await hardDeleteTransaction(transaction.id, user.id, confirmText, getClientIp(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  return NextResponse.json({ ok: true, deletedIds: result.deletedIds });
}
