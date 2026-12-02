import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { isLoginLocked, recordLoginAttempt } from '@/lib/manajemen/rate-limit';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('Login terkunci setelah 5 gagal per email (BR 8.2)', () => {
  it('belum terkunci di percobaan ke-4', async () => {
    const email = 'gagal@test.local';
    for (let i = 0; i < 4; i++) {
      await recordLoginAttempt({ email, ipAddress: '10.0.0.1', success: false });
    }
    expect(await isLoginLocked(email)).toBe(false);
  });

  it('terkunci di percobaan ke-5', async () => {
    const email = 'gagal2@test.local';
    for (let i = 0; i < 5; i++) {
      await recordLoginAttempt({ email, ipAddress: '10.0.0.2', success: false });
    }
    expect(await isLoginLocked(email)).toBe(true);
  });

  // Sengaja TIDAK ada lockout per IP (dicopot 2 Des 2026) -- pengurus masjid ini berbagi
  // 1 IP publik yang sama, jadi kesalahan password 1 orang di 1 akun tidak boleh ikut
  // mengunci akun pengurus lain yang berbeda sama sekali dari IP yang sama.
  it('email lain dari IP yang sama TIDAK ikut terkunci', async () => {
    const ip = '10.0.0.3';
    for (let i = 0; i < 5; i++) {
      await recordLoginAttempt({ email: `beda-${i}@test.local`, ipAddress: ip, success: false });
    }
    expect(await isLoginLocked('baru@test.local')).toBe(false);
  });

  it('login sukses tidak ikut dihitung sebagai percobaan gagal', async () => {
    const email = 'sukses@test.local';
    const user = await prisma.user.create({ data: { name: 'U', email, passwordHash: 'x' } });
    for (let i = 0; i < 4; i++) {
      await recordLoginAttempt({ email, ipAddress: '10.0.0.4', success: false });
    }
    await recordLoginAttempt({ email, ipAddress: '10.0.0.4', success: true, userId: user.id });
    expect(await isLoginLocked(email)).toBe(false);
  });
});
