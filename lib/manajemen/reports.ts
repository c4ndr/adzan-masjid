import { randomBytes, createHash } from 'crypto';
import { prisma } from '@/lib/db';
import { utcDateOnly } from '@/lib/manajemen/date-utils';
import type { ReportType } from '@prisma/client';

const LINK_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // BR-22: kedaluwarsa 30 hari

function startOfDayUtc(d: Date): Date {
  // getFullYear/getMonth/getDate di sini SENGAJA pakai getter lokal — itu buat nentuin
  // "tanggal kalender" yang dimaksud (mis. tanggal hari ini di server), BUKAN buat
  // menyimpan/membandingkan ke kolom DATE. Hasilnya baru di-anchor ke UTC lewat utcDateOnly
  // (lihat lib/manajemen/date-utils.ts) supaya aman tiap dibandingkan ke MySQL DATE.
  return utcDateOnly(d.getFullYear(), d.getMonth(), d.getDate());
}

// BR-20: Laporan Jumat = periode Jumat 00:00 sampai Kamis 23:59 SEBELUM Jumat laporan itu.
// Contoh PRD: laporan Jumat 27 Nov = 20 Nov 00:00 – 26 Nov 23:59.
export function fridayReportPeriod(fridayDate: Date): { start: Date; end: Date } {
  const friday = startOfDayUtc(fridayDate);
  const start = new Date(friday.getTime() - 7 * 24 * 60 * 60 * 1000);
  const end = new Date(friday.getTime() - 1); // sampai sesaat sebelum Jumat laporan (Kamis 23:59:59.999 UTC)
  return { start, end };
}

export function monthlyReportPeriod(year: number, month: number): { start: Date; end: Date } {
  const start = utcDateOnly(year, month - 1, 1);
  const end = new Date(utcDateOnly(year, month, 1).getTime() - 1);
  return { start, end };
}

export function yearlyReportPeriod(year: number): { start: Date; end: Date } {
  const start = utcDateOnly(year, 0, 1);
  const end = new Date(utcDateOnly(year + 1, 0, 1).getTime() - 1);
  return { start, end };
}

export interface FundReportRow {
  fundId: string;
  fundName: string;
  openingBalance: bigint;
  income: bigint;
  expense: bigint;
  closingBalance: bigint;
}

export interface ReportData {
  periodStart: Date;
  periodEnd: Date;
  funds: FundReportRow[];
  transactions: {
    id: bigint;
    direction: 'in' | 'out';
    amount: bigint;
    trxDate: Date;
    description: string;
    donorName: string | null;
    donorNamePublic: boolean;
    fundName: string;
    categoryName: string;
  }[];
}

// BR-21: cuma transaksi approved yang dipakai. Saldo awal periode = saldo di akhir periode
// sebelumnya — dihitung langsung sebagai "Σ approved sebelum periodStart" (secara matematis
// sama dengan saldo akhir periode sebelumnya, tanpa perlu rekursif per periode).
export async function computeReportData(
  mosqueId: bigint,
  periodStart: Date,
  periodEnd: Date,
  fundId?: bigint
): Promise<ReportData> {
  const funds = await prisma.fund.findMany({
    where: { mosqueId, ...(fundId ? { id: fundId } : {}) },
    orderBy: { sortOrder: 'asc' },
  });

  const fundRows: FundReportRow[] = [];
  for (const fund of funds) {
    const [openingIn, openingOut, periodIn, periodOut] = await Promise.all([
      prisma.transaction.aggregate({
        where: { fundId: fund.id, direction: 'in', status: 'approved', trxDate: { lt: periodStart } },
        _sum: { amount: true },
      }),
      prisma.transaction.aggregate({
        where: { fundId: fund.id, direction: 'out', status: 'approved', trxDate: { lt: periodStart } },
        _sum: { amount: true },
      }),
      prisma.transaction.aggregate({
        where: { fundId: fund.id, direction: 'in', status: 'approved', trxDate: { gte: periodStart, lte: periodEnd } },
        _sum: { amount: true },
      }),
      prisma.transaction.aggregate({
        where: { fundId: fund.id, direction: 'out', status: 'approved', trxDate: { gte: periodStart, lte: periodEnd } },
        _sum: { amount: true },
      }),
    ]);

    const openingBalance = (openingIn._sum.amount ?? BigInt(0)) - (openingOut._sum.amount ?? BigInt(0));
    const income = periodIn._sum.amount ?? BigInt(0);
    const expense = periodOut._sum.amount ?? BigInt(0);

    fundRows.push({
      fundId: fund.id.toString(),
      fundName: fund.name,
      openingBalance,
      income,
      expense,
      closingBalance: openingBalance + income - expense,
    });
  }

  const transactions = await prisma.transaction.findMany({
    where: {
      mosqueId,
      status: 'approved',
      trxDate: { gte: periodStart, lte: periodEnd },
      ...(fundId ? { fundId } : {}),
    },
    include: { fund: true, category: true },
    orderBy: { trxDate: 'asc' },
  });

  return {
    periodStart,
    periodEnd,
    funds: fundRows,
    transactions: transactions.map((t) => ({
      id: t.id,
      direction: t.direction,
      amount: t.amount,
      trxDate: t.trxDate,
      description: t.description,
      donorName: t.donorName,
      donorNamePublic: t.donorNamePublic,
      fundName: t.fund.name,
      categoryName: t.category.name,
    })),
  };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// BR-22: token acak minimal 32 karakter, kedaluwarsa 30 hari.
export async function createReportLink(params: {
  mosqueId: bigint;
  reportType: ReportType;
  periodStart: Date;
  periodEnd: Date;
  fundId?: bigint;
  createdBy: bigint;
}): Promise<string> {
  const token = randomBytes(32).toString('base64url'); // >32 karakter
  await prisma.reportLink.create({
    data: {
      mosqueId: params.mosqueId,
      tokenHash: hashToken(token),
      reportType: params.reportType,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      fundId: params.fundId ?? null,
      createdBy: params.createdBy,
      expiresAt: new Date(Date.now() + LINK_EXPIRY_MS),
    },
  });
  return token;
}

export async function verifyReportLink(token: string) {
  const link = await prisma.reportLink.findUnique({ where: { tokenHash: hashToken(token) }, include: { mosque: true } });
  if (!link) return null;
  if (link.expiresAt.getTime() < Date.now()) return null;
  return link;
}