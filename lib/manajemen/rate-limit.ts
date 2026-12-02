import { prisma } from '@/lib/db';

const WINDOW_MS = 15 * 60 * 1000; // BR 8.2: 5 percobaan gagal / 15 menit, per email
const MAX_ATTEMPTS = 5;

// Dulu juga dikunci per IP (cegah 1 penyerang nyoba banyak email) — dicopot 2 Des 2026:
// semua pengurus masjid ini memakai 1 jaringan/router yang sama (1 IP publik yang sama
// persis buat semuanya), jadi kesalahan ketik password SATU orang di SATU akun ikut
// mengunci akun-akun lain yang berbeda sama sekali selama 15 menit — bukan melindungi,
// malah bikin seluruh pengurus kena dampak kesalahan satu orang. Kunci per email saja
// sudah cukup menahan brute-force 1 akun tanpa efek samping itu.
export async function isLoginLocked(email: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MS);

  const byEmail = await prisma.auditLog.count({
    where: { action: 'login.failed', createdAt: { gte: since }, entityId: email },
  });
  return byEmail >= MAX_ATTEMPTS;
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
