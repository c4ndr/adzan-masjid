import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque, makeUser, makeMember, seedFundsAndCategories, makeProgram } from './finance-helpers';
import { recordTransaction } from '@/lib/manajemen/finance';
import { computeProgramProgress, programHasTransactions } from '@/lib/manajemen/programs';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('BR-30: realisasi & terkumpul program dihitung dari transaksi approved saja', () => {
  it('realisasi = Σ out approved, terkumpul = Σ in approved, pada program itu', async () => {
    const mosque = await makeMosque(10_000_000);
    const user = await makeUser('a@test.local');
    await makeMember(mosque.id, user.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    const program = await makeProgram(mosque.id, kasUmum.id, 35_000_000);

    // Penggalangan untuk program ini.
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(5_000_000), trxDate: new Date(), description: 'donasi program', createdBy: user.id, creatorRole: 'chair', programId: program.id,
    });
    // Realisasi untuk program ini.
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'belanja program', createdBy: user.id, creatorRole: 'chair', programId: program.id,
    });
    // Pengeluaran lewat batas -> pending -> TIDAK ikut realisasi.
    const pending = await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(2_000_000), trxDate: new Date(), description: 'belanja besar', createdBy: user.id, creatorRole: 'secretary', programId: program.id,
    });
    expect(pending.ok && pending.transaction.status).toBe('pending');

    // Transaksi tanpa program -> tidak ikut dihitung ke program ini.
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(1_000_000), trxDate: new Date(), description: 'infaq biasa', createdBy: user.id, creatorRole: 'chair',
    });

    const progress = await computeProgramProgress(program.id);
    expect(progress.collected).toBe(BigInt(5_000_000));
    expect(progress.realized).toBe(BigInt(2_000_000));
  });
});

describe('BR-31: program yang sudah punya transaksi tidak bisa dihapus, hanya diarsipkan', () => {
  it('program tanpa transaksi dianggap boleh dihapus', async () => {
    const mosque = await makeMosque();
    const { kasUmum } = await seedFundsAndCategories(mosque.id);
    const program = await makeProgram(mosque.id, kasUmum.id, 1_000_000);
    expect(await programHasTransactions(program.id)).toBe(false);
  });

  it('program yang sudah punya transaksi tidak boleh dihapus', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    await makeMember(mosque.id, user.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);
    const program = await makeProgram(mosque.id, kasUmum.id, 1_000_000);

    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(100_000), trxDate: new Date(), description: 'donasi', createdBy: user.id, creatorRole: 'chair', programId: program.id,
    });

    expect(await programHasTransactions(program.id)).toBe(true);
    // Statusnya tetap bisa diarsipkan (bukan dihapus) — ditandai berubah, bukan dibuang.
    const archived = await prisma.program.update({ where: { id: program.id }, data: { status: 'archived' } });
    expect(archived.status).toBe('archived');
  });
});
