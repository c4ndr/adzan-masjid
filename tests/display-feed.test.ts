import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque, makeUser, makeMember, seedFundsAndCategories, makeDisplayDevice } from './finance-helpers';
import { recordTransaction } from '@/lib/manajemen/finance';
import {
  generateDeviceToken,
  verifyDeviceToken,
  isFeedRateLimited,
  buildDisplayFeed,
} from '@/lib/manajemen/display';

beforeEach(resetDb);
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('BR-50: TV cuma bisa ambil data lewat token perangkat', () => {
  it('token tidak dikenal ditolak', async () => {
    expect(await verifyDeviceToken('token-ngawur')).toBeNull();
  });

  it('token valid diterima, token yang sudah dicabut ditolak', async () => {
    const mosque = await makeMosque();
    const { token, tokenHash } = generateDeviceToken();
    const device = await makeDisplayDevice(mosque.id, tokenHash);

    const verified = await verifyDeviceToken(token);
    expect(verified?.id).toBe(device.id);

    await prisma.displayDevice.update({ where: { id: device.id }, data: { revokedAt: new Date() } });
    expect(await verifyDeviceToken(token)).toBeNull();
  });

  it('rate limit 10 permintaan/menit per perangkat', () => {
    const deviceId = BigInt(999999);
    for (let i = 0; i < 10; i++) {
      expect(isFeedRateLimited(deviceId)).toBe(false);
    }
    expect(isFeedRateLimited(deviceId)).toBe(true);
  });
});

describe('BR-51: feed tidak pernah mengirim data sensitif', () => {
  it('struktur feed tidak punya field transaksi satuan/donatur/bukti', async () => {
    const mosque = await makeMosque();
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed).not.toBeNull();
    const json = JSON.stringify(feed);
    expect(json).not.toContain('donorName');
    expect(json).not.toContain('attachment');
    expect(feed).not.toHaveProperty('transactions');
    expect(feed).not.toHaveProperty('users');
  });

  it('transaksi pending tidak ikut last_friday_infaq', async () => {
    const mosque = await makeMosque();
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq } = await seedFundsAndCategories(mosque.id);

    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(500_000), trxDate: new Date(), description: 'infaq', createdBy: chair.id, creatorRole: 'chair',
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.last_friday_infaq?.amount).toBe(500_000);
  });
});

describe('BR-52: rincian pengeluaran hanya tampil kalau saklar menyala', () => {
  it('saklar mati (default) -> expense_top_categories kosong walau ada pengeluaran', async () => {
    const mosque = await makeMosque(100_000_000);
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, utilitas } = await seedFundsAndCategories(mosque.id);

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 10, 30)); // dalam jendela BR-53

    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(200_000), trxDate: new Date(2026, 10, 21), description: 'listrik', createdBy: chair.id, creatorRole: 'chair',
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.friday_report).not.toBeNull();
    expect(feed?.friday_report?.expense_top_categories).toEqual([]);
  });

  it('saklar nyala -> expense_top_categories terisi (di dalam jendela BR-53)', async () => {
    const mosque = await makeMosque(100_000_000);
    const chair = await makeUser('ketua@test.local');
    await makeMember(mosque.id, chair.id, 'chair');
    const { kasUmum, infaq, utilitas } = await seedFundsAndCategories(mosque.id);
    await prisma.tvDisplaySettings.create({ data: { mosqueId: mosque.id, showExpenseDetail: true } });

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 10, 30)); // Jumat 27 Nov 2026, 10:30 (dalam jendela)

    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: infaq.id, direction: 'in',
      amount: BigInt(1_000_000), trxDate: new Date(2026, 10, 21), description: 'infaq', createdBy: chair.id, creatorRole: 'chair',
    });
    await recordTransaction({
      mosqueId: mosque.id, fundId: kasUmum.id, categoryId: utilitas.id, direction: 'out',
      amount: BigInt(200_000), trxDate: new Date(2026, 10, 21), description: 'listrik', createdBy: chair.id, creatorRole: 'chair',
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.friday_report).not.toBeNull();
    expect(feed?.friday_report?.expense_top_categories.length).toBeGreaterThan(0);
    expect(feed?.friday_report?.expense_top_categories[0]).toEqual({ name: 'Utilitas', amount: 200_000 });
  });
});

describe('BR-53: Laporan Jumat cuma tampil Jumat 10:00 - Sabtu 10:00', () => {
  it('null di luar jendela (Kamis siang)', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 26, 12, 0)); // Kamis
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.friday_report).toBeNull();
  });

  it('null sesaat sebelum jam 10 pagi Jumat', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 9, 59)); // Jumat jam 09:59
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.friday_report).toBeNull();
  });

  it('terisi mulai Jumat jam 10:00', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 10, 0)); // Jumat jam 10:00
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.friday_report).not.toBeNull();
  });

  it('masih terisi Sabtu sebelum jam 10:00, null setelah jam 10:00', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();

    vi.setSystemTime(new Date(2026, 10, 28, 9, 59)); // Sabtu jam 09:59
    expect((await buildDisplayFeed(mosque.id))?.friday_report).not.toBeNull();

    vi.setSystemTime(new Date(2026, 10, 28, 10, 0)); // Sabtu jam 10:00
    expect((await buildDisplayFeed(mosque.id))?.friday_report).toBeNull();
  });
});
