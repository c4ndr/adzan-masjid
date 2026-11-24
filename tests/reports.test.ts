import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque, makeUser, makeMember, seedFundsAndCategories } from './finance-helpers';
import { recordTransaction } from '@/lib/manajemen/finance';
import {
  fridayReportPeriod,
  monthlyReportPeriod,
  yearlyReportPeriod,
  computeReportData,
  createReportLink,
  verifyReportLink,
} from '@/lib/manajemen/reports';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('BR-20: periode laporan Jumat', () => {
  it('contoh PRD: laporan Jumat 27 Nov 2026 = 20 Nov 00:00 - 26 Nov 23:59', () => {
    const { start, end } = fridayReportPeriod(new Date(2026, 10, 27)); // bulan 0-index, 10=November
    // Dibandingkan sebagai angka milidetik (UTC) — menghindari ambiguitas getter lokal vs UTC.
    expect(start.getTime()).toBe(Date.UTC(2026, 10, 20));
    expect(end.getTime()).toBe(Date.UTC(2026, 10, 27) - 1);
  });
});

describe('Periode bulanan & tahunan', () => {
  it('bulanan mencakup seluruh hari di bulan itu', () => {
    const { start, end } = monthlyReportPeriod(2026, 11);
    expect(start.getTime()).toBe(Date.UTC(2026, 10, 1));
    expect(end.getTime()).toBe(Date.UTC(2026, 11, 1) - 1);
  });

  it('tahunan mencakup 1 Jan - 31 Des', () => {
    const { start, end } = yearlyReportPeriod(2026);
    expect(start.getTime()).toBe(Date.UTC(2026, 0, 1));
    expect(end.getTime()).toBe(Date.UTC(2027, 0, 1) - 1);
  });
});

describe('BR-21: laporan cuma pakai approved; saldo awal = saldo akhir periode sebelumnya', () => {
  it('transaksi pending tidak ikut dihitung di laporan', async () => {
    const mosque = await makeMosque(1_000_000);
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    const now = new Date();

    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(500_000), trxDate: now, description: 'approved', createdBy: chair.id, creatorRole: 'chair',
    });
    // Pengeluaran besar oleh sekretaris -> selalu pending, tidak boleh ikut ke laporan.
    const secretary = await makeUser('sekretaris@test.local');
    await makeMember(mosque.id, secretary.id, 'secretary');
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(50_000), trxDate: now, description: 'pending', createdBy: secretary.id, creatorRole: 'secretary',
    });

    const { start: monthStart, end: monthEnd } = monthlyReportPeriod(now.getFullYear(), now.getMonth() + 1);
    const report = await computeReportData(mosque.id, monthStart, monthEnd);

    expect(report.transactions).toHaveLength(1);
    expect(report.transactions[0].description).toBe('approved');
    const kasRow = report.funds.find((f) => f.fundId === kasUmum.id.toString());
    expect(kasRow?.income).toBe(BigInt(500_000));
    expect(kasRow?.expense).toBe(BigInt(0)); // pending tidak dihitung
  });

  it('saldo awal periode ini = saldo akhir periode sebelumnya', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);

    // Transaksi bulan lalu — pakai tanggal 15 (jauh dari batas bulan) biar bebas dari efek
    // zona waktu di percobaan ini sendiri.
    const now = new Date();
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 15);
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(300_000), trxDate: lastMonthDate, description: 'bulan lalu', createdBy: chair.id, creatorRole: 'chair',
    });

    const thisMonth = monthlyReportPeriod(now.getFullYear(), now.getMonth() + 1);
    const prevMonthNum = now.getMonth() === 0 ? 12 : now.getMonth();
    const prevYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    const prevMonth = monthlyReportPeriod(prevYear, prevMonthNum);

    const prevReport = await computeReportData(mosque.id, prevMonth.start, prevMonth.end);
    const thisReport = await computeReportData(mosque.id, thisMonth.start, thisMonth.end);

    const prevClosing = prevReport.funds.find((f) => f.fundId === kasUmum.id.toString())?.closingBalance;
    const thisOpening = thisReport.funds.find((f) => f.fundId === kasUmum.id.toString())?.openingBalance;
    expect(thisOpening).toBe(prevClosing);
    expect(thisOpening).toBe(BigInt(300_000));
  });
});

describe('BR-22: tautan laporan token acak >=32 karakter, kedaluwarsa 30 hari', () => {
  it('token yang dibuat panjangnya cukup & bisa diverifikasi', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');

    const period = monthlyReportPeriod(2026, 11);
    const token = await createReportLink({
      mosqueId: mosque.id,
      reportType: 'monthly',
      periodStart: period.start,
      periodEnd: period.end,
      createdBy: chair.id,
    });

    expect(token.length).toBeGreaterThanOrEqual(32);
    const verified = await verifyReportLink(token);
    expect(verified).not.toBeNull();
    expect(verified?.mosqueId).toBe(mosque.id);
  });

  it('tautan ditolak setelah lewat 30 hari', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');

    const period = monthlyReportPeriod(2026, 11);
    const token = await createReportLink({
      mosqueId: mosque.id,
      reportType: 'monthly',
      periodStart: period.start,
      periodEnd: period.end,
      createdBy: chair.id,
    });

    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000);
    const verified = await verifyReportLink(token);
    expect(verified).toBeNull();
    vi.useRealTimers();
  });

  it('token ngawur ditolak', async () => {
    expect(await verifyReportLink('token-ngawur')).toBeNull();
  });
});
