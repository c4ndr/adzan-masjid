import { prisma } from '@/lib/db';
import { computeReportData } from '@/lib/manajemen/reports';
import { generateReportPdf } from '@/lib/manajemen/report-pdf';

// Dipakai bersama oleh unduh PDF langsung (admin login) dan serve tautan publik BR-22 —
// satu tempat yang menjamin nama donatur selalu disamarkan sama di kedua jalur (lihat
// generateReportPdf).
export async function buildReportPdf(
  mosqueId: bigint,
  periodStart: Date,
  periodEnd: Date,
  periodLabel: string,
  fundId?: bigint
): Promise<Buffer> {
  const [mosque, data, chairMember, treasurerMember] = await Promise.all([
    prisma.mosque.findUnique({ where: { id: mosqueId } }),
    computeReportData(mosqueId, periodStart, periodEnd, fundId),
    prisma.member.findFirst({ where: { mosqueId, role: 'chair', isActive: true }, include: { user: true } }),
    prisma.member.findFirst({ where: { mosqueId, role: 'treasurer', isActive: true }, include: { user: true } }),
  ]);
  if (!mosque) throw new Error('Masjid tidak ditemukan');

  return generateReportPdf(data, {
    mosqueName: mosque.name,
    mosqueAddress: mosque.address,
    periodLabel,
    chairName: chairMember?.user.name ?? null,
    treasurerName: treasurerMember?.user.name ?? null,
  });
}
