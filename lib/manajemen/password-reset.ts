import { randomBytes, createHash } from 'crypto';
import { prisma } from '@/lib/db';

const RESET_EXPIRY_MS = 60 * 60 * 1000; // BR 8.4: kedaluwarsa 60 menit

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Belum ada layanan email di project ini — tautan ini TIDAK dikirim otomatis, cuma
// ditampilkan sekali ke Ketua (mis. di halaman Pengurus & Akses) untuk di-relay manual
// (WhatsApp dst). Lihat catatan di laporan Tahap 1.
export async function createPasswordResetToken(userId: bigint): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await prisma.passwordReset.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + RESET_EXPIRY_MS),
    },
  });
  return token;
}

export async function consumePasswordResetToken(
  token: string,
  newPasswordHash: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const reset = await prisma.passwordReset.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!reset || reset.usedAt || reset.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: 'Tautan reset password tidak valid atau sudah kedaluwarsa' };
  }

  await prisma.$transaction([
    prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    prisma.user.update({
      where: { id: reset.userId },
      data: { passwordHash: newPasswordHash, mustResetPassword: false },
    }),
    // Password baru = semua sesi lama (kalau ada) tidak lagi bisa dipakai.
    prisma.session.updateMany({
      where: { userId: reset.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  return { ok: true };
}
