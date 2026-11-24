import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { createReportLink } from '@/lib/manajemen/reports';
import { resolvePeriod } from '@/lib/manajemen/report-period';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import type { ReportType } from '@prisma/client';

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const reportType = body?.type as ReportType | undefined;
  if (!mosqueId || !reportType) return NextResponse.json({ error: 'Data tidak lengkap' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const period = resolvePeriod(reportType, body?.date ?? null);
  if (!period) return NextResponse.json({ error: 'Periode tidak valid' }, { status: 400 });

  const fundId = body?.fundId ? BigInt(body.fundId) : undefined;
  const token = await createReportLink({
    mosqueId,
    reportType,
    periodStart: period.start,
    periodEnd: period.end,
    fundId,
    createdBy: user.id,
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'report.shared',
    entityType: 'report_link',
    after: { reportType, periodStart: period.start.toISOString(), periodEnd: period.end.toISOString() },
    ipAddress: getClientIp(req),
  });

  const url = `${req.nextUrl.origin}/api/public/reports/${token}`;
  const whatsappText = `Laporan Keuangan — ${period.label}\nLihat/unduh PDF-nya di sini: ${url}\nJazakumullah khairan katsiran atas infaq jamaah.`;

  return NextResponse.json({ url, whatsappText, expiresInDays: 30 });
}
