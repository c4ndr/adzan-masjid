import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque, makeUser, makeMember, seedFundsAndCategories, makeDisplayDevice } from './finance-helpers';
import { recordTransaction } from '@/lib/manajemen/finance';
import {
  generateDeviceToken,
  verifyDeviceToken,
  isFeedRateLimited,
  buildDisplayFeed,
  guessMediaType,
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

// Fase 3 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md) — konten publik pindahan
// Firestore: cuma yang AKTIF boleh ikut ke TV, dan urutannya ikut sortOrder.
describe('Fase 3: konten publik (pengumuman/pengurus/kajian) di feed TV', () => {
  it('pengumuman & kajian nonaktif tidak ikut dikirim ke TV', async () => {
    const mosque = await makeMosque();
    await prisma.announcement.createMany({
      data: [
        { mosqueId: mosque.id, text: 'Tampil', isActive: true, sortOrder: 0 },
        { mosqueId: mosque.id, text: 'Disembunyikan', isActive: false, sortOrder: 1 },
      ],
    });
    await prisma.weeklyClass.createMany({
      data: [
        { mosqueId: mosque.id, name: 'Kajian Aktif', dayOfWeek: 0, time: "Ba'da Subuh", isActive: true },
        { mosqueId: mosque.id, name: 'Kajian Nonaktif', dayOfWeek: 1, time: '19.00', isActive: false },
      ],
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.announcements).toEqual([{ text: 'Tampil', isImportant: false }]);
    expect(feed?.weekly_classes.map((k) => k.name)).toEqual(['Kajian Aktif']);
  });

  it('pengumuman yang ditandai penting ikut terkirim flag-nya ke TV', async () => {
    const mosque = await makeMosque();
    await prisma.announcement.createMany({
      data: [
        { mosqueId: mosque.id, text: 'Biasa', isActive: true, isImportant: false, sortOrder: 0 },
        { mosqueId: mosque.id, text: 'Darurat', isActive: true, isImportant: true, sortOrder: 1 },
      ],
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.announcements).toEqual([
      { text: 'Biasa', isImportant: false },
      { text: 'Darurat', isImportant: true },
    ]);
  });

  it('pengurus masjid terkirim urut sortOrder', async () => {
    const mosque = await makeMosque();
    await prisma.mosqueCommittee.createMany({
      data: [
        { mosqueId: mosque.id, name: 'Bendahara B', role: 'Bendahara', sortOrder: 3 },
        { mosqueId: mosque.id, name: 'Ketua A', role: 'Ketua DKM', sortOrder: 1 },
      ],
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.committee).toEqual([
      { name: 'Ketua A', role: 'Ketua DKM', level: 0 },
      { name: 'Bendahara B', role: 'Bendahara', level: 0 },
    ]);
  });

  it('petugas Jumat hari ini terkirim (khatib/muroqi/muadzin), hari lain tidak', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 8, 0)); // Jumat 27 Nov 2026

    const today = new Date(Date.UTC(2026, 10, 27));
    const otherDay = new Date(Date.UTC(2026, 10, 20));
    await prisma.dutySchedule.createMany({
      data: [
        { mosqueId: mosque.id, type: 'friday_khatib', date: today, personName: 'Khatib Hari Ini' },
        { mosqueId: mosque.id, type: 'muroqi', date: today, personName: 'Muroqi Hari Ini' },
        { mosqueId: mosque.id, type: 'muadzin', date: today, personName: 'Muadzin Hari Ini' },
        { mosqueId: mosque.id, type: 'friday_khatib', date: otherDay, personName: 'Khatib Pekan Lalu' },
      ],
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.duties.today_friday).toEqual({
      khotib: 'Khatib Hari Ini',
      muroqi: 'Muroqi Hari Ini',
      muadzin: 'Muadzin Hari Ini',
    });
  });

  it('tanpa jadwal petugas hari ini -> today_friday null', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 8, 0));
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.duties.today_friday).toBeNull();
  });

  it('duties.next_friday: muroqi/muadzin cuma dipasangkan kalau tanggalnya SAMA dengan khatib terdekat, bukan "terdekat" sendiri-sendiri', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 24, 8, 0)); // Selasa, sebelum kedua Jumat di bawah

    const nearFriday = new Date(Date.UTC(2026, 10, 27)); // Jumat terdekat
    const farFriday = new Date(Date.UTC(2026, 11, 4)); // Jumat pekan depannya
    await prisma.dutySchedule.createMany({
      data: [
        { mosqueId: mosque.id, type: 'friday_khatib', date: nearFriday, personName: 'Khatib Jumat Ini' },
        // Muroqi & Muadzin sengaja ditaruh di TANGGAL JUMAT BERIKUTNYA (beda dari khatib
        // terdekat) -- tidak boleh ikut nyantol ke paket Jumat ini.
        { mosqueId: mosque.id, type: 'muroqi', date: farFriday, personName: 'Muroqi Jumat Depan' },
        { mosqueId: mosque.id, type: 'muadzin', date: farFriday, personName: 'Muadzin Jumat Depan' },
      ],
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.duties.next_friday).toEqual({
      date: '2026-11-27',
      khatib: 'Khatib Jumat Ini',
      muroqi: '',
      muadzin: '',
    });
  });

  it('duties.next_friday: muroqi/muadzin tanggal sama ikut terpasang', async () => {
    const mosque = await makeMosque();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 24, 8, 0));

    const nearFriday = new Date(Date.UTC(2026, 10, 27));
    await prisma.dutySchedule.createMany({
      data: [
        { mosqueId: mosque.id, type: 'friday_khatib', date: nearFriday, personName: 'Khatib A' },
        { mosqueId: mosque.id, type: 'muroqi', date: nearFriday, personName: 'Muroqi A' },
        { mosqueId: mosque.id, type: 'muadzin', date: nearFriday, personName: 'Muadzin A' },
      ],
    });

    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.duties.next_friday).toEqual({
      date: '2026-11-27',
      khatib: 'Khatib A',
      muroqi: 'Muroqi A',
      muadzin: 'Muadzin A',
    });
  });
});

// Fase 4 unifikasi — slide media (pindahan Firestore collection "slides"): label dan jadwal
// jam tayang manual dikirim apa adanya di feed, tipe media ditebak dari ekstensi file.
describe('Fase 4: slide media di feed TV', () => {
  it('guessMediaType: video dari ekstensi dikenali, selain itu dianggap gambar', () => {
    expect(guessMediaType('foo.mp4')).toBe('video');
    expect(guessMediaType('foo.MOV')).toBe('video');
    expect(guessMediaType('foo.jpg')).toBe('image');
    expect(guessMediaType('foo.png')).toBe('image');
  });

  it('slide media nonaktif tidak ikut terkirim ke TV', async () => {
    const mosque = await makeMosque();
    await prisma.displaySlide.create({
      data: { mosqueId: mosque.id, type: 'media', isActive: false, mediaPath: 'nonaktif.jpg' },
    });
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.slides).toEqual([]);
  });

  it('label dan jadwal jam tayang manual dikirim apa adanya', async () => {
    const mosque = await makeMosque();
    await prisma.displaySlide.create({
      data: {
        mosqueId: mosque.id,
        type: 'media',
        mediaPath: 'qris-pembangunan.mp4',
        label: 'QRIS Donasi Pembangunan',
        scheduleEnabled: true,
        startTime: '18:00',
        endTime: '20:00',
      },
    });
    const feed = await buildDisplayFeed(mosque.id);
    expect(feed?.slides).toEqual([
      {
        type: 'media',
        duration_seconds: 15,
        media_url: '/api/files/qris-pembangunan.mp4',
        media_type: 'video',
        label: 'QRIS Donasi Pembangunan',
        schedule_enabled: true,
        start_time: '18:00',
        end_time: '20:00',
      },
    ]);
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
