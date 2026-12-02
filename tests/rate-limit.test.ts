import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { recordLoginAttempt } from '@/lib/manajemen/rate-limit';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

// BR 8.2 (lockout per email/IP) dicabut total 2 Des 2026 atas permintaan eksplisit pemilik --
// tidak ada batasan percobaan login sama sekali. recordLoginAttempt() sekarang cuma menulis
// audit log, jadi yang diuji di sini cuma itu (tidak ada lagi fungsi blokir untuk diuji).
describe('recordLoginAttempt: audit log percobaan login (tanpa blokir apa pun)', () => {
  it('percobaan gagal tercatat sebagai login.failed', async () => {
    await recordLoginAttempt({ email: 'gagal@test.local', ipAddress: '10.0.0.1', success: false });
    const log = await prisma.auditLog.findFirst({ where: { action: 'login.failed', entityId: 'gagal@test.local' } });
    expect(log).not.toBeNull();
    expect(log?.ipAddress).toBe('10.0.0.1');
  });

  it('percobaan sukses tercatat sebagai login.success dengan userId', async () => {
    const user = await prisma.user.create({ data: { name: 'U', email: 'sukses@test.local', passwordHash: 'x' } });
    await recordLoginAttempt({ email: user.email, ipAddress: '10.0.0.2', success: true, userId: user.id });
    const log = await prisma.auditLog.findFirst({ where: { action: 'login.success', entityId: user.email } });
    expect(log).not.toBeNull();
    expect(log?.userId).toBe(user.id);
  });

  it('percobaan berkali-kali gagal untuk akun yang sama TIDAK diblokir', async () => {
    const email = 'gagal-berkali@test.local';
    for (let i = 0; i < 20; i++) {
      await recordLoginAttempt({ email, ipAddress: '10.0.0.3', success: false });
    }
    const count = await prisma.auditLog.count({ where: { action: 'login.failed', entityId: email } });
    expect(count).toBe(20);
  });
});
