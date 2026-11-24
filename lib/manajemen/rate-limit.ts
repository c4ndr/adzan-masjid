import { prisma } from '@/lib/db';

const WINDOW_MS = 15 * 60 * 1000; // BR 8.2: 5 percobaan gagal / 15 menit, per email DAN per IP
const MAX_ATTEMPTS = 5;

// Dua penghitung independen — dikunci kalau SALAH SATU sudah 5x gagal dalam 15 menit:
// per email (cegah brute-force 1 akun) dan per IP (cegah 1 penyerang nyoba banyak email).
export async function isLoginLocked(email: string, ipAddress: string | null): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MS);

  const byEmail = await prisma.auditLog.count({
    where: { action: 'login.failed', createdAt: { gte: since }, entityId: email },
  });
  if (byEmail >= MAX_ATTEMPTS) return true;

  if (ipAddress) {
    const byIp = await prisma.auditLog.count({
      where: { action: 'login.failed', createdAt: { gte: since }, ipAddress },
    });
    if (byIp >= MAX_ATTEMPTS) return true;
  }

  return false;
}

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
