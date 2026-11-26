import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque } from './finance-helpers';
import { createPairingCode, consumePairingCode, claimPairingCode, verifyDeviceToken } from '@/lib/manajemen/display';

beforeEach(resetDb);
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

// Pemasangan TV tanpa ketik token manual (~/.claude/plans/melodic-puzzling-teacup.md).

describe('createPairingCode: kode 6 karakter, charset tanpa simbol ambigu', () => {
  it('kode terdiri 6 karakter dari charset yang ditentukan (tanpa O/0/I/1/L)', async () => {
    const { code } = await createPairingCode();
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it('kedaluwarsa sekitar 10 menit sejak dibuat', async () => {
    const before = Date.now();
    const { expiresAt } = await createPairingCode();
    const diffMin = (expiresAt.getTime() - before) / 60000;
    // Toleransi kecil (bukan pas <=10 persis) — `before` diambil SESAAT sebelum panggilan,
    // jadi hasilnya bisa sepersekian detik lebih dari 10 menit, bukan bug logika.
    expect(diffMin).toBeGreaterThan(9.9);
    expect(diffMin).toBeLessThanOrEqual(10.1);
  });

  it('dua kode yang dibuat berurutan tidak sama', async () => {
    const a = await createPairingCode();
    const b = await createPairingCode();
    expect(a.code).not.toBe(b.code);
  });
});

describe('consumePairingCode: TV polling status', () => {
  it('status "waiting" selama belum diklaim admin', async () => {
    const { code } = await createPairingCode();
    expect(await consumePairingCode(code)).toEqual({ status: 'waiting' });
  });

  it('kode tidak dikenal -> "expired"', async () => {
    expect(await consumePairingCode('ZZZZZZ')).toEqual({ status: 'expired' });
  });

  it('kode yang sudah lewat waktu -> "expired"', async () => {
    const { code } = await createPairingCode();
    vi.useFakeTimers();
    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(await consumePairingCode(code)).toEqual({ status: 'expired' });
  });

  it('setelah diklaim, consume mengembalikan token device ASLI (bukan kode pendek) lalu baris langsung terhapus (sekali pakai)', async () => {
    const mosque = await makeMosque();
    const { code } = await createPairingCode();

    const claimed = await claimPairingCode(code, mosque.id, 'TV Ruang Utama');
    expect(claimed.ok).toBe(true);

    const first = await consumePairingCode(code);
    expect(first.status).toBe('claimed');
    if (first.status !== 'claimed') throw new Error('unreachable');
    expect(first.token).toHaveLength(43); // randomBytes(32).toString('base64url')

    // Token yang dikembalikan harus token device SUNGGUHAN yang valid buat feed TV.
    const device = await verifyDeviceToken(first.token);
    expect(device?.mosqueId).toBe(mosque.id);

    // Sekali pakai — percobaan kedua tidak menemukan apa-apa lagi (baris sudah dihapus).
    expect(await consumePairingCode(code)).toEqual({ status: 'expired' });
  });
});

describe('claimPairingCode: admin konfirmasi dari HP', () => {
  it('kode tidak dikenal/kedaluwarsa ditolak', async () => {
    const mosque = await makeMosque();
    const result = await claimPairingCode('ZZZZZZ', mosque.id, 'TV Test');
    expect(result.ok).toBe(false);
  });

  it('kode yang sudah pernah diklaim tidak bisa diklaim dua kali', async () => {
    const mosque = await makeMosque();
    const { code } = await createPairingCode();

    const first = await claimPairingCode(code, mosque.id, 'TV Pertama');
    expect(first.ok).toBe(true);

    const second = await claimPairingCode(code, mosque.id, 'TV Kedua');
    expect(second.ok).toBe(false);
  });

  it('klaim berhasil membuat DisplayDevice sungguhan milik masjid yang benar', async () => {
    const mosque = await makeMosque();
    const { code } = await createPairingCode();

    const result = await claimPairingCode(code, mosque.id, 'TV Ruang Utama');
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('unreachable');

    const device = await prisma.displayDevice.findUnique({ where: { id: result.deviceId } });
    expect(device?.mosqueId).toBe(mosque.id);
    expect(device?.name).toBe('TV Ruang Utama');
  });
});
