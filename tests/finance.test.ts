import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque, makeUser, makeMember, seedFundsAndCategories, makeProgram } from './finance-helpers';
import {
  recordTransaction,
  approveTransaction,
  rejectTransaction,
  correctTransaction,
  transferBetweenFunds,
  computeFundBalance,
  publicDonorName,
  validateTrxDate,
  hardDeleteTransaction,
  hardDeleteFund,
  HARD_DELETE_CONFIRM_PHRASE,
} from '@/lib/manajemen/finance';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('BR-01: nominal harus bilangan bulat positif', () => {
  it('menolak nominal 0 atau negatif', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    await makeMember(mosque.id, user.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);

    const result = await recordTransaction({
      mosqueId: mosque.id,
      fundId: kasUmum.id,
      categoryId: infaq.id,
      direction: 'in',
      amount: BigInt(0),
      trxDate: new Date(),
      description: 'tes',
      createdBy: user.id,
      creatorRole: 'chair',
    });
    expect(result.ok).toBe(false);
  });
});

describe('BR-02: saldo pos dana = Σ in approved − Σ out approved', () => {
  it('cuma menghitung transaksi approved', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    await makeMember(mosque.id, user.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);

    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'infaq', createdBy: user.id, creatorRole: 'chair',
    });
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(30_000), trxDate: new Date(), description: 'listrik', createdBy: user.id, creatorRole: 'chair',
    });

    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(70_000));
  });
});

describe('BR-03: pemasukan selalu langsung approved', () => {
  it('status income selalu approved berapa pun nominalnya', async () => {
    const mosque = await makeMosque(100);
    const user = await makeUser('a@test.local');
    await makeMember(mosque.id, user.id, 'treasurer');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);

    const result = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(999_999_999), trxDate: new Date(), description: 'infaq besar', createdBy: user.id, creatorRole: 'treasurer',
    });
    expect(result.ok && result.transaction.status).toBe('approved');
  });
});

describe('BR-04: pengeluaran di atas batas jadi pending; Sekretaris selalu pending', () => {
  it('pengeluaran <= batas langsung approved', async () => {
    const mosque = await makeMosque(1_000_000);
    const user = await makeUser('bendahara@test.local');
    await makeMember(mosque.id, user.id, 'treasurer');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'modal', createdBy: user.id, creatorRole: 'treasurer',
    });

    const result = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(500_000), trxDate: new Date(), description: 'listrik', createdBy: user.id, creatorRole: 'treasurer',
    });
    expect(result.ok && result.transaction.status).toBe('approved');
  });

  it('pengeluaran > batas jadi pending', async () => {
    const mosque = await makeMosque(1_000_000);
    const user = await makeUser('bendahara@test.local');
    await makeMember(mosque.id, user.id, 'treasurer');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'modal', createdBy: user.id, creatorRole: 'treasurer',
    });

    const result = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'renovasi', createdBy: user.id, creatorRole: 'treasurer',
    });
    expect(result.ok && result.transaction.status).toBe('pending');
  });

  it('pengeluaran oleh Sekretaris SELALU pending walau nominal kecil', async () => {
    const mosque = await makeMosque(1_000_000);
    const user = await makeUser('sekretaris@test.local');
    await makeMember(mosque.id, user.id, 'secretary');
    const { kasUmum, utilitas } = await seedFundsAndCategories(mosque.id);

    const result = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(10_000), trxDate: new Date(), description: 'kecil', createdBy: user.id, creatorRole: 'secretary',
    });
    expect(result.ok && result.transaction.status).toBe('pending');
  });
});

describe('BR-05: tidak bisa menyetujui transaksi buatan sendiri', () => {
  it('Ketua tunggal ditolak menyetujui pengajuannya sendiri', async () => {
    const mosque = await makeMosque(1_000_000);
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'modal', createdBy: chair.id, creatorRole: 'chair',
    });
    const pending = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'besar', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!pending.ok) throw new Error('setup gagal');

    const approval = await approveTransaction(pending.transaction.id, chair.id);
    expect(approval.ok).toBe(false);
    if (!approval.ok) expect(approval.error).toContain('satu Ketua');
  });

  it('Ketua kedua BOLEH menyetujui pengajuan Ketua pertama', async () => {
    const mosque = await makeMosque(1_000_000);
    const chair1 = await makeUser('ketua1@test.local');
    const chair2 = await makeUser('ketua2@test.local');
    await makeMember(mosque.id, chair1.id, 'chair');
    await makeMember(mosque.id, chair2.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'modal', createdBy: chair1.id, creatorRole: 'chair',
    });
    const pending = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'besar', createdBy: chair1.id, creatorRole: 'chair',
    });
    if (!pending.ok) throw new Error('setup gagal');

    const approval = await approveTransaction(pending.transaction.id, chair2.id);
    expect(approval.ok).toBe(true);
  });
});

describe('BR-06 & BR-07: pending tidak pengaruhi saldo; saldo tidak boleh negatif', () => {
  it('transaksi pending tidak mengurangi saldo sampai disetujui', async () => {
    const mosque = await makeMosque(1_000_000);
    const chair1 = await makeUser('ketua1@test.local');
    const chair2 = await makeUser('ketua2@test.local');
    await makeMember(mosque.id, chair1.id, 'chair');
    await makeMember(mosque.id, chair2.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'modal', createdBy: chair1.id, creatorRole: 'chair',
    });
    const pending = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'besar', createdBy: chair1.id, creatorRole: 'chair',
    });
    if (!pending.ok) throw new Error('setup gagal');

    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(5_000_000));
    await approveTransaction(pending.transaction.id, chair2.id);
    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(3_000_000));
  });

  it('pengeluaran yang bikin saldo negatif DITOLAK saat dicatat (langsung approved)', async () => {
    const mosque = await makeMosque(10_000_000); // batas tinggi supaya langsung approved
    const user = await makeUser('bendahara@test.local');
    await makeMember(mosque.id, user.id, 'treasurer');
    const { kasUmum, utilitas } = await seedFundsAndCategories(mosque.id);

    const result = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(100_000), trxDate: new Date(), description: 'saldo kosong', createdBy: user.id, creatorRole: 'treasurer',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('tidak cukup');
    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(0));
  });

  it('pengeluaran pending DITOLAK (jadi rejected) saat disetujui kalau saldo sudah tidak cukup', async () => {
    const mosque = await makeMosque(1_000);
    const chair1 = await makeUser('ketua1@test.local');
    const chair2 = await makeUser('ketua2@test.local');
    await makeMember(mosque.id, chair1.id, 'chair');
    await makeMember(mosque.id, chair2.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000), trxDate: new Date(), description: 'modal', createdBy: chair1.id, creatorRole: 'chair',
    });
    // dua pengajuan pending yang sama-sama "muat" sendiri-sendiri tapi tidak kalau digabung
    const p1 = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(4_000), trxDate: new Date(), description: 'A', createdBy: chair1.id, creatorRole: 'chair',
    });
    const p2 = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(4_000), trxDate: new Date(), description: 'B', createdBy: chair1.id, creatorRole: 'chair',
    });
    if (!p1.ok || !p2.ok) throw new Error('setup gagal');

    await approveTransaction(p1.transaction.id, chair2.id);
    const secondApproval = await approveTransaction(p2.transaction.id, chair2.id);
    expect(secondApproval.ok).toBe(false);

    const rejected = await prisma.transaction.findUnique({ where: { id: p2.transaction.id } });
    expect(rejected?.status).toBe('rejected');
  });
});

describe('BR-09: koreksi', () => {
  it('koreksi membalik saldo & menandai transaksi asal "Dikoreksi"', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const original = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'salah input', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!original.ok) throw new Error('setup gagal');

    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(100_000));

    const correction = await correctTransaction(original.transaction.id, chair.id, 'salah ketik nominal infaq');
    expect(correction.ok).toBe(true);
    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(0));

    const originalRow = await prisma.transaction.findUnique({ where: { id: original.transaction.id } });
    expect(originalRow?.isCorrected).toBe(true);
  });

  it('transaksi yang sudah dikoreksi tidak bisa dikoreksi kedua kali', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const original = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'x', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!original.ok) throw new Error('setup gagal');

    await correctTransaction(original.transaction.id, chair.id, 'alasan pertama yang valid');
    const second = await correctTransaction(original.transaction.id, chair.id, 'alasan kedua yang valid juga');
    expect(second.ok).toBe(false);
  });

  it('transaksi koreksi tidak bisa dikoreksi lagi', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const original = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'x', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!original.ok) throw new Error('setup gagal');
    const correction = await correctTransaction(original.transaction.id, chair.id, 'alasan yang cukup panjang');
    if (!correction.ok) throw new Error('setup gagal');

    const correctTheCorrection = await correctTransaction(correction.transaction.id, chair.id, 'coba koreksi koreksi');
    expect(correctTheCorrection.ok).toBe(false);
  });

  it('alasan koreksi kurang dari 10 karakter ditolak', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const original = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'x', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!original.ok) throw new Error('setup gagal');

    const result = await correctTransaction(original.transaction.id, chair.id, 'pendek');
    expect(result.ok).toBe(false);
  });
});

describe('BR-10 & BR-11: transfer antar pos', () => {
  it('transfer operasional->operasional langsung approved, dua transaksi berpasangan', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const keduaFund = await prisma.fund.create({ data: { mosqueId: mosque.id, name: 'Kas Umum 2', type: 'operational' } });
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(500_000), trxDate: new Date(), description: 'modal', createdBy: chair.id, creatorRole: 'chair',
    });

    const result = await transferBetweenFunds({
      mosqueId: mosque.id, fromFundId: kasUmum.id, toFundId: keduaFund.id, amount: BigInt(200_000),
      trxDate: new Date(), description: 'pindah kas', actorUserId: chair.id, actorRole: 'chair',
    });
    expect(result.ok).toBe(true);
    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(300_000));
    expect(await computeFundBalance(keduaFund.id)).toBe(BigInt(200_000));

    const legs = await prisma.transaction.findMany({ where: { mosqueId: mosque.id, category: { name: 'Transfer antar pos' } } });
    expect(legs).toHaveLength(2);
    expect(legs[0].transferGroupId).toBe(legs[1].transferGroupId);
  });

  it('transfer dari dana terikat ke operasional jadi pending & wajib alasan', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, zakat, infaq } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: zakat.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(500_000), trxDate: new Date(), description: 'zakat masuk', createdBy: chair.id, creatorRole: 'chair',
    });

    const withoutReason = await transferBetweenFunds({
      mosqueId: mosque.id, fromFundId: zakat.id, toFundId: kasUmum.id, amount: BigInt(100_000),
      trxDate: new Date(), description: 'pindah', actorUserId: chair.id, actorRole: 'chair',
    });
    expect(withoutReason.ok).toBe(false);

    const withReason = await transferBetweenFunds({
      mosqueId: mosque.id, fromFundId: zakat.id, toFundId: kasUmum.id, amount: BigInt(100_000),
      trxDate: new Date(), description: 'pindah', reason: 'butuh operasional mendesak', actorUserId: chair.id, actorRole: 'chair',
    });
    expect(withReason.ok).toBe(true);
    if (withReason.ok) {
      const tx = await prisma.transaction.findUnique({ where: { id: withReason.transaction.id } });
      expect(tx?.status).toBe('pending');
    }
    // Saldo belum berubah karena masih pending.
    expect(await computeFundBalance(zakat.id)).toBe(BigInt(500_000));
  });

  it('transfer gagal sebagian tidak meninggalkan satu transaksi saja (atomik)', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum } = await seedFundsAndCategories(mosque.id);

    // Pos tujuan sengaja tidak ada (id ngawur) supaya transfer gagal validasi SEBELUM nulis apa pun.
    const result = await transferBetweenFunds({
      mosqueId: mosque.id, fromFundId: kasUmum.id, toFundId: BigInt(999999), amount: BigInt(10_000),
      trxDate: new Date(), description: 'gagal', actorUserId: chair.id, actorRole: 'chair',
    });
    expect(result.ok).toBe(false);

    const count = await prisma.transaction.count({ where: { mosqueId: mosque.id } });
    expect(count).toBe(0);
  });
});

describe('BR-12: pos dana/kategori normalnya tidak dihapus, cuma dinonaktifkan', () => {
  it('pos dana nonaktif tidak bisa dipakai transaksi baru', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    await makeMember(mosque.id, user.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    await prisma.fund.update({ where: { id: kasUmum.id }, data: { isActive: false } });

    const result = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(10_000), trxDate: new Date(), description: 'x', createdBy: user.id, creatorRole: 'chair',
    });
    expect(result.ok).toBe(false);
  });
});

// Di luar BR-09/BR-12 PRD — hapus permanen ditambah atas permintaan eksplisit pemilik
// (lihat komentar hardDeleteTransaction/hardDeleteFund di lib/manajemen/finance.ts).
describe('Hapus permanen (override pemilik di luar BR-09/BR-12)', () => {
  it('menolak tanpa frasa konfirmasi yang tepat', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const tx = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'x', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!tx.ok) throw new Error('setup gagal');

    const result = await hardDeleteTransaction(tx.transaction.id, chair.id, 'salah ketik');
    expect(result.ok).toBe(false);
    expect(await prisma.transaction.findUnique({ where: { id: tx.transaction.id } })).not.toBeNull();
  });

  it('menghapus transaksi approved permanen & saldo ikut berubah', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const tx = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'coba', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!tx.ok) throw new Error('setup gagal');
    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(2_000_000));

    const result = await hardDeleteTransaction(tx.transaction.id, chair.id, HARD_DELETE_CONFIRM_PHRASE);
    expect(result.ok).toBe(true);
    expect(await computeFundBalance(kasUmum.id)).toBe(BigInt(0));
    expect(await prisma.transaction.findUnique({ where: { id: tx.transaction.id } })).toBeNull();

    const log = await prisma.auditLog.findFirst({ where: { action: 'transaction.hard_deleted', entityId: tx.transaction.id.toString() } });
    expect(log).not.toBeNull();
  });

  it('menghapus satu kaki transfer ikut menghapus pasangannya', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const keduaFund = await prisma.fund.create({ data: { mosqueId: mosque.id, name: 'Kas Umum 2', type: 'operational' } });
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(500_000), trxDate: new Date(), description: 'modal', createdBy: chair.id, creatorRole: 'chair',
    });
    const transfer = await transferBetweenFunds({
      mosqueId: mosque.id, fromFundId: kasUmum.id, toFundId: keduaFund.id, amount: BigInt(200_000),
      trxDate: new Date(), description: 'pindah kas', actorUserId: chair.id, actorRole: 'chair',
    });
    if (!transfer.ok) throw new Error('setup gagal');

    const result = await hardDeleteTransaction(transfer.transaction.id, chair.id, HARD_DELETE_CONFIRM_PHRASE);
    expect(result.ok).toBe(true);
    const legs = await prisma.transaction.findMany({ where: { mosqueId: mosque.id, category: { name: 'Transfer antar pos' } } });
    expect(legs).toHaveLength(0);
  });

  it('menghapus transaksi koreksi saja mengembalikan transaksi asal jadi bisa dikoreksi lagi', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const original = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'x', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!original.ok) throw new Error('setup gagal');
    const correction = await correctTransaction(original.transaction.id, chair.id, 'alasan yang cukup panjang');
    if (!correction.ok) throw new Error('setup gagal');

    const result = await hardDeleteTransaction(correction.transaction.id, chair.id, HARD_DELETE_CONFIRM_PHRASE);
    expect(result.ok).toBe(true);

    const originalRow = await prisma.transaction.findUnique({ where: { id: original.transaction.id } });
    expect(originalRow?.isCorrected).toBe(false);
    expect(await correctTransaction(original.transaction.id, chair.id, 'koreksi ulang sekarang boleh')).toMatchObject({ ok: true });
  });

  it('menghapus pos dana permanen ikut menghapus semua transaksi & program di dalamnya', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(300_000), trxDate: new Date(), description: 'x', createdBy: chair.id, creatorRole: 'chair',
    });
    const program = await makeProgram(mosque.id, kasUmum.id, 1_000_000);

    const result = await hardDeleteFund(kasUmum.id, chair.id, HARD_DELETE_CONFIRM_PHRASE);
    expect(result.ok).toBe(true);
    expect(await prisma.fund.findUnique({ where: { id: kasUmum.id } })).toBeNull();
    expect(await prisma.transaction.count({ where: { fundId: kasUmum.id } })).toBe(0);
    expect(await prisma.program.findUnique({ where: { id: program.id } })).toBeNull();
  });
});

describe('BR-13: tanggal transaksi', () => {
  it('menolak tanggal di masa depan untuk semua peran', () => {
    const future = new Date(Date.now() + 86400000);
    expect(validateTrxDate(future, 'chair')).not.toBeNull();
    expect(validateTrxDate(future, 'treasurer')).not.toBeNull();
  });

  it('menolak lebih dari 90 hari ke belakang untuk non-Ketua', () => {
    const old = new Date(Date.now() - 100 * 86400000);
    expect(validateTrxDate(old, 'treasurer')).not.toBeNull();
  });

  it('Ketua boleh input lebih dari 90 hari ke belakang', () => {
    const old = new Date(Date.now() - 100 * 86400000);
    expect(validateTrxDate(old, 'chair')).toBeNull();
  });
});

describe('BR-14: nama donatur privat tampil "Hamba Allah" di permukaan publik', () => {
  it('nama privat disamarkan, nama publik ditampilkan', () => {
    expect(publicDonorName('Budi', false)).toBe('Hamba Allah');
    expect(publicDonorName('Budi', true)).toBe('Budi');
    expect(publicDonorName(null, true)).toBe('Hamba Allah');
  });
});

describe('Penolakan juga berlaku untuk reject (bukan cuma approve)', () => {
  it('tidak bisa menolak transaksi buatan sendiri', async () => {
    const mosque = await makeMosque(1_000_000);
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'modal', createdBy: chair.id, creatorRole: 'chair',
    });
    const pending = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'besar', createdBy: chair.id, creatorRole: 'chair',
    });
    if (!pending.ok) throw new Error('setup gagal');

    const result = await rejectTransaction(pending.transaction.id, chair.id, 'alasan');
    expect(result.ok).toBe(false);
  });
});
