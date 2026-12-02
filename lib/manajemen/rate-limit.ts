import { prisma } from '@/lib/db';

// BR 8.2 (lockout 5 gagal/15 menit, per email dan per IP) dicabut total 2 Des 2026 atas
// permintaan eksplisit pemilik — tidak ada batasan percobaan login sama sekali lagi, baik
// per akun maupun per IP. Fungsi ini sekarang CUMA menulis audit log (login.success/failed,
// terlihat di viewAuditLog), tidak lagi dipakai untuk memblokir login apa pun.
export async function recordLoginAttempt(params: {
  email: string;
  ipAddress: string | null;
  success: boolean;
  userId?: bigint;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action: params.success ? 'login.success' : 'login.failed',
      entityType: 'user',
      entityId: params.email,
      userId: params.userId ?? null,
      ipAddress: params.ipAddress,
    },
  });
}
