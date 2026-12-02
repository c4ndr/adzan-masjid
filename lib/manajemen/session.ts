import { randomBytes, createHash } from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';

export const SESSION_COOKIE = 'manajemen_session';
const INACTIVITY_LIMIT_MS = 8 * 60 * 60 * 1000; // BR 8.3: kedaluwarsa 8 jam tidak aktif

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Token mentah cuma ada di cookie klien — yang disimpan di DB cuma hash-nya, jadi kalau
// database bocor, token sesi yang tersimpan tidak bisa langsung dipakai login ulang.
export async function createSession(
  userId: bigint,
  meta: { ipAddress: string | null; userAgent: string | null }
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      lastActiveAt: now,
      expiresAt: new Date(now.getTime() + INACTIVITY_LIMIT_MS),
    },
  });
  return token;
}

export interface SessionUser {
  id: bigint;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  mustResetPassword: boolean;
}

// Dipanggil tiap request ke area /manajemen & API-nya. Mengembalikan null kalau token
// tidak ada/salah/sudah dicabut/lewat 8 jam tidak aktif — dan ikut memperpanjang masa aktif
// sesi yang masih valid (rolling window, bukan jam mati sejak login).
export async function getSessionUser(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!session || session.revokedAt) return null;

  const now = new Date();
  if (now.getTime() - session.lastActiveAt.getTime() > INACTIVITY_LIMIT_MS) {
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: now } });
    return null;
  }

  await prisma.session.update({
    where: { id: session.id },
    data: { lastActiveAt: now, expiresAt: new Date(now.getTime() + INACTIVITY_LIMIT_MS) },
  });

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    isSuperAdmin: session.user.isSuperAdmin,
    mustResetPassword: session.user.mustResetPassword,
  };
}

export async function revokeSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// Helper buat Server Component/Route Handler: baca cookie request ini & cari user-nya sekalian.
export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  return getSessionUser(store.get(SESSION_COOKIE)?.value);
}
