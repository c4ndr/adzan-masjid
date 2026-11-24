import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { utcDateOnly } from '@/lib/manajemen/date-utils';

// Dipakai kartu "Saldo awal bulan / Pemasukan / Pengeluaran / Saldo akhir" (6.2) — saldo
// awal = Σ approved SEBELUM bulan terpilih, pemasukan/pengeluaran = Σ approved DI DALAM
// bulan itu saja. Kalau fundId tidak diisi, dihitung gabungan semua pos dana.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  const month = req.nextUrl.searchParams.get('month'); // YYYY-MM
  if (!mosqueId || !month) return NextResponse.json({ error: 'mosqueId dan month wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const fundIdParam = req.nextUrl.searchParams.get('fundId');
  const fundFilter = fundIdParam ? { fundId: BigInt(fundIdParam) } : {};

  const [y, m] = month.split('-').map(Number);
  // utcDateOnly — bukan `new Date(y,m,d)` lokal — supaya batas tanggal ini tidak mundur
  // satu hari saat dibandingkan ke kolom DATE di MySQL (server ini WIB/UTC+7).
  const monthStart = utcDateOnly(y, m - 1, 1);
  const monthEnd = utcDateOnly(y, m, 1);

  const [openingIn, openingOut, periodIn, periodOut] = await Promise.all([
    prisma.transaction.aggregate({
      where: { mosqueId, ...fundFilter, direction: 'in', status: 'approved', trxDate: { lt: monthStart } },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { mosqueId, ...fundFilter, direction: 'out', status: 'approved', trxDate: { lt: monthStart } },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { mosqueId, ...fundFilter, direction: 'in', status: 'approved', trxDate: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { mosqueId, ...fundFilter, direction: 'out', status: 'approved', trxDate: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
  ]);

  const openingBalance = (openingIn._sum.amount ?? BigInt(0)) - (openingOut._sum.amount ?? BigInt(0));
  const income = periodIn._sum.amount ?? BigInt(0);
  const expense = periodOut._sum.amount ?? BigInt(0);
  const closingBalance = openingBalance + income - expense;

  return NextResponse.json({
    openingBalance: openingBalance.toString(),
    income: income.toString(),
    expense: expense.toString(),
    closingBalance: closingBalance.toString(),
  });
}
