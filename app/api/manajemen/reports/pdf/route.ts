import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { resolvePeriod } from '@/lib/manajemen/report-period';
import { buildReportPdf } from '@/lib/manajemen/build-report-pdf';
import type { ReportType } from '@prisma/client';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const reportType = req.nextUrl.searchParams.get('type') as ReportType | null;
  if (!reportType) return NextResponse.json({ error: 'Jenis laporan tidak valid' }, { status: 400 });
  const period = resolvePeriod(reportType, req.nextUrl.searchParams.get('date'));
  if (!period) return NextResponse.json({ error: 'Periode tidak valid' }, { status: 400 });

  const fundIdParam = req.nextUrl.searchParams.get('fundId');
  const pdf = await buildReportPdf(mosqueId, period.start, period.end, period.label, fundIdParam ? BigInt(fundIdParam) : undefined);

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="laporan-${reportType}.pdf"`,
    },
  });
}
