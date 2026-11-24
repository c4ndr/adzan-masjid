import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { computeFundBalance } from '@/lib/manajemen/finance';
import { utcDateOnly } from '@/lib/manajemen/date-utils';

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const now = new Date();
  // utcDateOnly — bukan `new Date(y,m,d)` lokal — supaya batas tanggal ini tidak mundur
  // satu hari saat dibandingkan ke kolom DATE di MySQL (server ini WIB/UTC+7).
  const monthStart = utcDateOnly(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = utcDateOnly(now.getFullYear(), now.getMonth() + 1, 1);

  const funds = await prisma.fund.findMany({ where: { mosqueId, isActive: true }, orderBy: { sortOrder: 'asc' } });
  const fundBalances = await Promise.all(funds.map((f) => computeFundBalance(f.id)));
  const totalBalance = fundBalances.reduce((sum, b) => sum + b, BigInt(0));

  const [incomeThisMonth, expenseThisMonth] = await Promise.all([
    prisma.transaction.aggregate({
      where: { mosqueId, direction: 'in', status: 'approved', trxDate: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.aggregate({
      where: { mosqueId, direction: 'out', status: 'approved', trxDate: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  const infaqJumatLast = await prisma.transaction.findFirst({
    where: { mosqueId, status: 'approved', category: { name: 'Infaq Jumat' } },
    orderBy: { trxDate: 'desc' },
  });

  // Kotak "Menunggu persetujuan Ketua": Ketua lihat semua pending masjid ini, peran lain
  // cuma lihat pengajuan miliknya sendiri (sesuai 6.1).
  const pending = await prisma.transaction.findMany({
    where: {
      mosqueId,
      status: 'pending',
      ...(guard.member.role === 'chair' ? {} : { createdBy: user.id }),
    },
    include: { fund: true, category: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const recent = await prisma.transaction.findMany({
    where: { mosqueId },
    include: { fund: true, category: true },
    orderBy: [{ createdAt: 'desc' }],
    take: 5,
  });

  // Grafik arus kas 6 bulan — cuma transaksi approved.
  const sixMonthsAgo = utcDateOnly(now.getFullYear(), now.getMonth() - 5, 1);
  const sixMonthTx = await prisma.transaction.findMany({
    where: { mosqueId, status: 'approved', trxDate: { gte: sixMonthsAgo } },
    select: { direction: true, amount: true, trxDate: true },
  });
  const cashflowMap = new Map<string, { income: bigint; expense: bigint }>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    cashflowMap.set(monthKey(d), { income: BigInt(0), expense: BigInt(0) });
  }
  for (const t of sixMonthTx) {
    const key = monthKey(t.trxDate);
    const bucket = cashflowMap.get(key);
    if (!bucket) continue;
    if (t.direction === 'in') bucket.income += t.amount;
    else bucket.expense += t.amount;
  }

  return NextResponse.json({
    totalBalance: totalBalance.toString(),
    funds: funds.map((f, i) => ({
      id: f.id.toString(),
      name: f.name,
      type: f.type,
      balance: fundBalances[i].toString(),
    })),
    incomeThisMonth: { amount: (incomeThisMonth._sum.amount ?? BigInt(0)).toString(), count: incomeThisMonth._count },
    expenseThisMonth: { amount: (expenseThisMonth._sum.amount ?? BigInt(0)).toString(), count: expenseThisMonth._count },
    lastFridayInfaq: infaqJumatLast
      ? { date: infaqJumatLast.trxDate.toISOString().slice(0, 10), amount: infaqJumatLast.amount.toString() }
      : null,
    pendingApprovals: pending.map((p) => ({
      id: p.id.toString(),
      description: p.description,
      amount: p.amount.toString(),
      direction: p.direction,
      fundName: p.fund.name,
      categoryName: p.category.name,
    })),
    recentTransactions: recent.map((t) => ({
      id: t.id.toString(),
      direction: t.direction,
      amount: t.amount.toString(),
      trxDate: t.trxDate.toISOString().slice(0, 10),
      description: t.description,
      status: t.status,
      fundName: t.fund.name,
    })),
    cashflow6Months: Array.from(cashflowMap.entries()).map(([month, v]) => ({
      month,
      income: v.income.toString(),
      expense: v.expense.toString(),
    })),
  });
}
