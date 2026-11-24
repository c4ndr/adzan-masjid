import { NextRequest, NextResponse } from 'next/server';
import { verifyReportLink } from '@/lib/manajemen/reports';
import { buildReportPdf } from '@/lib/manajemen/build-report-pdf';

// BR-22/BR-50-ish: publik sengaja (ini yang dibagikan ke jamaah lewat WhatsApp), TAPI cuma
// bisa diakses dengan token acak yang benar & belum kedaluwarsa (30 hari) — tidak ada daftar
///listing laporan publik, dan nama donatur tetap disamarkan (lihat generateReportPdf/BR-14).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await verifyReportLink(token);
  if (!link) return NextResponse.json({ error: 'Tautan tidak valid atau sudah kedaluwarsa' }, { status: 404 });

  const label =
    link.reportType === 'friday'
      ? `Laporan Jumat ${link.periodEnd.toLocaleDateString('id-ID')}`
      : link.reportType === 'monthly'
        ? `Laporan Bulanan ${link.periodStart.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`
        : `Laporan Tahunan ${link.periodStart.getFullYear()}`;

  const pdf = await buildReportPdf(link.mosqueId, link.periodStart, link.periodEnd, label, link.fundId ?? undefined);

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="laporan-keuangan.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}
