import { fridayReportPeriod, monthlyReportPeriod, yearlyReportPeriod } from '@/lib/manajemen/reports';
import type { ReportType } from '@prisma/client';

// Dipakai sama-sama oleh route preview, unduh PDF, dan buat tautan bagikan — biar
// interpretasi query param "type/date" selalu konsisten di ketiganya.
export function resolvePeriod(
  reportType: ReportType,
  dateParam: string | null
): { start: Date; end: Date; label: string } | null {
  if (reportType === 'friday') {
    const friday = dateParam ? new Date(dateParam) : new Date();
    if (Number.isNaN(friday.getTime())) return null;
    const { start, end } = fridayReportPeriod(friday);
    return { start, end, label: `Laporan Jumat ${friday.toLocaleDateString('id-ID')}` };
  }
  if (reportType === 'monthly') {
    const [y, m] = (dateParam || '').split('-').map(Number);
    if (!y || !m) return null;
    const { start, end } = monthlyReportPeriod(y, m);
    return { start, end, label: `Laporan Bulanan ${start.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}` };
  }
  if (reportType === 'yearly') {
    const y = Number(dateParam);
    if (!y) return null;
    const { start, end } = yearlyReportPeriod(y);
    return { start, end, label: `Laporan Tahunan ${y}` };
  }
  return null;
}
