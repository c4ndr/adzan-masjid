import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { computeReportData } from '@/lib/manajemen/reports';
import { resolvePeriod } from '@/lib/manajemen/report-period';
import type { ReportType } from '@prisma/client';

function serializeReportData(data: Awaited<ReturnType<typeof computeReportData>>) {
  return {
    periodStart: data.periodStart.toISOString().slice(0, 10),
    periodEnd: data.periodEnd.toISOString().slice(0, 10),
    funds: data.funds.map((f) => ({
      fundId: f.fundId,
      fundName: f.fundName,
      openingBalance: f.openingBalance.toString(),
      income: f.income.toString(),
      expense: f.expense.toString(),
      closingBalance: f.closingBalance.toString(),
    })),
    transactions: data.transactions.map((t) => ({
      id: t.id.toString(),
      direction: t.direction,
      amount: t.amount.toString(),
      trxDate: t.trxDate.toISOString().slice(0, 10),
      description: t.description,
      fundName: t.fundName,
      categoryName: t.categoryName,
    })),
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const reportType = req.nextUrl.searchParams.get('type') as ReportType | null;
  if (!reportType || !['friday', 'monthly', 'yearly'].includes(reportType)) {
    return NextResponse.json({ error: 'Jenis laporan tidak valid' }, { status: 400 });
  }
  const period = resolvePeriod(reportType, req.nextUrl.searchParams.get('date'));
  if (!period) return NextResponse.json({ error: 'Periode tidak valid' }, { status: 400 });

  const fundIdParam = req.nextUrl.searchParams.get('fundId');
  const data = await computeReportData(mosqueId, period.start, period.end, fundIdParam ? BigInt(fundIdParam) : undefined);

  return NextResponse.json({ label: period.label, ...serializeReportData(data) });
}
