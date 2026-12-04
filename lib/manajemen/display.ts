import { randomBytes, createHash } from 'crypto';
import { mkdir, writeFile, stat } from 'fs/promises';
import path from 'path';
import { prisma } from '@/lib/db';
import { computeFundBalance } from '@/lib/manajemen/finance';
import { computeProgramProgress } from '@/lib/manajemen/programs';
import { fridayReportPeriod, computeReportData } from '@/lib/manajemen/reports';
import { utcDateOnly } from '@/lib/manajemen/date-utils';
import { UPLOADS_DIR as DISPLAY_UPLOADS_DIR } from '@/lib/uploads-fs';

// Folder SAMA dengan /api/files (media TV & logo/QRIS adalah pengecualian "boleh publik"
// dari BR 8.8) — jadi media slide finansial baru ini diserve lewat rute publik yang sudah
// ada (/api/files/[...path]), tidak perlu URL bertanda tangan seperti bukti transaksi.
// Disamakan dengan IMAGE_EXT di app/api/files/route.ts (2 Des 2026) -- sebelumnya daftar di
// sini lebih sempit, jadi foto yang SUDAH muncul di galeri FilePicker (lolos validasi
// route.ts) ternyata ditolak lagi di sini begitu dipilih jadi slide ("Tipe file tidak
// didukung") -- ketahuan lewat file nyata "Masjid.raudhatul.ullum.jfif" yang gagal ditambah.
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif', '.bmp', '.heic', '.heif']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov']);
const MEDIA_EXT = new Set([...IMAGE_EXT, ...VIDEO_EXT]);
// BR 8.8: batas ukuran upload (sebelumnya cuma dicek ekstensi, tanpa batas ukuran sama
// sekali — Route Handler App Router tidak punya limit body bawaan). Batas gambar dinaikkan
// dari 5 MB ke 20 MB (2 Des 2026) — foto kamera HP modern (48MP+) sering 8-15 MB, 5 MB
// terlalu kecil dan bikin upload gagal terus-menerus untuk kasus yang wajar.
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

function sanitizeFileName(originalName: string): string {
  const base = path.basename(originalName).normalize('NFC');
  const cleaned = base.replace(/[^a-zA-Z0-9 ._-]/g, '_').replace(/^\.+/, '').trim();
  return cleaned || 'file';
}

async function uniqueFileName(dir: string, desiredName: string): Promise<string> {
  const ext = path.extname(desiredName);
  const stem = desiredName.slice(0, desiredName.length - ext.length);
  let candidate = desiredName;
  let n = 1;
  while (
    await stat(path.join(dir, candidate))
      .then(() => true)
      .catch(() => false)
  ) {
    n += 1;
    candidate = `${stem}-${n}${ext}`;
  }
  return candidate;
}

// Dipakai feed TV & API admin buat tahu tipe media dari ekstensi file — sama pola dengan
// guessMediaType di app/admin/slide/page.tsx (Firestore lama) yang sedang dipensiunkan.
export function guessMediaType(path: string): 'image' | 'video' {
  return /\.(mp4|webm|mov|mkv)$/i.test(path) ? 'video' : 'image';
}

export async function saveDisplayMedia(file: File): Promise<{ fileName: string } | { error: string }> {
  const ext = path.extname(file.name).toLowerCase();
  if (!MEDIA_EXT.has(ext)) return { error: 'Tipe file tidak didukung. Hanya gambar atau video.' };

  const maxBytes = IMAGE_EXT.has(ext) ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size > maxBytes) {
    return { error: `Ukuran file maksimal ${IMAGE_EXT.has(ext) ? '20 MB' : '200 MB'}` };
  }

  await mkdir(DISPLAY_UPLOADS_DIR, { recursive: true });
  const fileName = await uniqueFileName(DISPLAY_UPLOADS_DIR, sanitizeFileName(file.name));
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(DISPLAY_UPLOADS_DIR, fileName), buffer);
  return { fileName };
}

// Dipakai saat admin pilih file yang SUDAH ada di folder upload (lewat FilePicker) alih-alih
// upload baru — path.basename buang komponen folder apa pun biar tidak bisa baca file di luar
// DISPLAY_UPLOADS_DIR, lalu dicek benar ada & tipenya didukung sebelum dipakai sebagai mediaPath.
export async function resolveExistingMedia(fileName: string): Promise<{ fileName: string } | { error: string }> {
  const name = path.basename(fileName);
  const ext = path.extname(name).toLowerCase();
  if (!MEDIA_EXT.has(ext)) return { error: 'Tipe file tidak didukung. Hanya gambar atau video.' };

  const exists = await stat(path.join(DISPLAY_UPLOADS_DIR, name)).then(() => true).catch(() => false);
  if (!exists) return { error: 'File tidak ditemukan di folder upload.' };
  return { fileName: name };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// BR-50: token acak min. 32 byte, disimpan sebagai hash — token ASLI cuma ditampilkan sekali
// saat perangkat dibuat (bagian 7 PRD).
export function generateDeviceToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

export async function verifyDeviceToken(token: string) {
  const device = await prisma.displayDevice.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { mosque: true },
  });
  if (!device || device.revokedAt) return null;
  return device;
}

// Pemasangan TV tanpa ketik token manual (~/.claude/plans/melodic-puzzling-teacup.md) — TV
// cuma TAMPILKAN kode pendek ini + QR, admin yang ketik/scan di HP-nya sendiri. Charset
// sengaja tanpa huruf/angka ambigu (hindari O/0, I/1/L) supaya transkripsi dari layar TV ke
// HP tidak salah baca.
const PAIRING_CODE_CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PAIRING_CODE_LENGTH = 6;
const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_UNEXPIRED_PAIRING_CODES = 50; // jaga-jaga loop/bug, bukan anti-abuse serius (skala pilot)

function randomPairingCode(): string {
  const bytes = randomBytes(PAIRING_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) {
    code += PAIRING_CODE_CHARSET[bytes[i] % PAIRING_CODE_CHARSET.length];
  }
  return code;
}

// TV panggil ini saat belum punya token tersimpan — bikin kode baru 6 karakter, kedaluwarsa
// 10 menit. Baris yang sudah lewat kedaluwarsanya dibuang dulu (pembersihan sederhana, tabel
// ini selalu kecil) sebelum cek batas & bikin baris baru.
export async function createPairingCode(): Promise<{ code: string; expiresAt: Date }> {
  await prisma.displayPairingCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });

  const unexpiredCount = await prisma.displayPairingCode.count();
  if (unexpiredCount >= MAX_UNEXPIRED_PAIRING_CODES) {
    throw new Error('Terlalu banyak kode pemasangan belum terpakai, coba lagi sebentar');
  }

  const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);
  // Collision 6-karakter dari 32 simbol (~1 miliar kombinasi) praktis mustahil, tapi retry
  // singkat tetap aman kalau suatu hari ternyata kebentur @unique.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const row = await prisma.displayPairingCode.create({ data: { code: randomPairingCode(), expiresAt } });
      return { code: row.code, expiresAt: row.expiresAt };
    } catch (err) {
      if (!(err instanceof Error) || !err.message.includes('Unique constraint') || attempt === 4) throw err;
    }
  }
  throw new Error('Gagal membuat kode pemasangan');
}

// TV polling ini tiap beberapa detik. Begitu claimedToken terisi (admin sudah konfirmasi di
// HP-nya), baris langsung DIHAPUS supaya kode itu tidak bisa diambil/diklaim dua kali (sekali
// pakai, sama prinsip BR-50 buat token device aslinya).
export async function consumePairingCode(
  code: string
): Promise<{ status: 'waiting' } | { status: 'expired' } | { status: 'claimed'; token: string }> {
  const row = await prisma.displayPairingCode.findUnique({ where: { code } });
  if (!row || row.expiresAt.getTime() < Date.now()) return { status: 'expired' };
  if (!row.claimedToken) return { status: 'waiting' };

  await prisma.displayPairingCode.delete({ where: { id: row.id } });
  return { status: 'claimed', token: row.claimedToken };
}

// Admin panggil ini setelah mengetik/scan kode dari TV + nama perangkat. Bikin DisplayDevice
// asli (token device sungguhan, BUKAN kode pendek ini) seperti pemasangan manual sebelumnya,
// lalu titipkan token itu ke baris kode supaya TV yang polling bisa mengambilnya sekali.
export async function claimPairingCode(
  code: string,
  mosqueId: bigint,
  name: string
): Promise<{ ok: true; deviceId: bigint } | { ok: false; error: string }> {
  const row = await prisma.displayPairingCode.findUnique({ where: { code } });
  if (!row || row.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: 'Kode sudah kedaluwarsa atau tidak ditemukan — minta TV menampilkan kode baru' };
  }
  if (row.claimedToken) {
    return { ok: false, error: 'Kode ini sudah pernah dipakai' };
  }

  const { token, tokenHash } = generateDeviceToken();
  const device = await prisma.displayDevice.create({ data: { mosqueId, name, tokenHash } });
  await prisma.displayPairingCode.update({ where: { id: row.id }, data: { claimedToken: token, claimedAt: new Date() } });

  return { ok: true, deviceId: device.id };
}

// Rate limit 10 req/menit per token (bagian 7 PRD) — in-memory, cukup buat satu proses
// next-server standalone di server ini (bukan sistem terdistribusi), jadi tidak perlu
// nulis ke database tiap poll TV (beda dari rate limit login yang memang perlu diaudit).
const FEED_WINDOW_MS = 60 * 1000;
const FEED_MAX_REQUESTS = 10;
const feedBuckets = new Map<string, number[]>();

export function isFeedRateLimited(deviceId: bigint): boolean {
  const key = deviceId.toString();
  const now = Date.now();
  const hits = (feedBuckets.get(key) ?? []).filter((t) => now - t < FEED_WINDOW_MS);
  hits.push(now);
  feedBuckets.set(key, hits);
  return hits.length > FEED_MAX_REQUESTS;
}

function startOfTodayUtc(): Date {
  const now = new Date();
  return utcDateOnly(now.getFullYear(), now.getMonth(), now.getDate());
}

async function nextDutyPerson(mosqueId: bigint, type: 'imam' | 'muadzin'): Promise<string | null> {
  const row = await prisma.dutySchedule.findFirst({
    where: { mosqueId, type, date: { gte: startOfTodayUtc() } },
    orderBy: { date: 'asc' },
  });
  return row?.personName ?? null;
}

// Banner Jumat di layout classic/paper (app/display/page.tsx) butuh khatib+muroqi+muadzin untuk
// HARI INI saja (bukan yang terdekat) — beda dari nextDutyPerson di atas.
async function todayFridayDuty(mosqueId: bigint) {
  const today = startOfTodayUtc();
  const rows = await prisma.dutySchedule.findMany({
    where: { mosqueId, date: today, type: { in: ['friday_khatib', 'muroqi', 'muadzin'] } },
  });
  if (rows.length === 0) return null;
  return {
    khotib: rows.find((r) => r.type === 'friday_khatib')?.personName ?? '',
    muroqi: rows.find((r) => r.type === 'muroqi')?.personName ?? '',
    muadzin: rows.find((r) => r.type === 'muadzin')?.personName ?? '',
  };
}

// Kartu "Petugas Jumat" tema "Tema Lengkap" (berbeda dari todayFridayDuty di atas yang cuma
// HARI INI) — tiap Jumat bisa punya "paket" petugas beda (khatib+muroqi+muadzin SATU TANGGAL
// yang sama), jadi muroqi/muadzin dicari untuk tanggal khatib yang sama, bukan "terdekat"
// sendiri-sendiri (yang bisa salah pasang kalau tanggalnya beda). Jendela tampil (Kamis 14:00
// s.d. Jumat 14:00) dihitung di client (app/display/page.tsx) dari field `date` di sini.
async function nextFridayPackage(
  mosqueId: bigint
): Promise<{ date: string; khatib: string; muroqi: string; muadzin: string } | null> {
  const khatibRow = await prisma.dutySchedule.findFirst({
    where: { mosqueId, type: 'friday_khatib', date: { gte: startOfTodayUtc() } },
    orderBy: { date: 'asc' },
  });
  if (!khatibRow) return null;

  const others = await prisma.dutySchedule.findMany({
    where: { mosqueId, date: khatibRow.date, type: { in: ['muroqi', 'muadzin'] } },
  });

  return {
    date: khatibRow.date.toISOString().slice(0, 10),
    khatib: khatibRow.personName,
    muroqi: others.find((r) => r.type === 'muroqi')?.personName ?? '',
    muadzin: others.find((r) => r.type === 'muadzin')?.personName ?? '',
  };
}

async function nextStudy(mosqueId: bigint): Promise<{ title: string; person: string; when: string } | null> {
  const row = await prisma.dutySchedule.findFirst({
    where: { mosqueId, type: 'study', date: { gte: startOfTodayUtc() } },
    orderBy: { date: 'asc' },
  });
  if (!row) return null;
  const dateLabel = row.date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return {
    title: row.title ?? '',
    person: row.personName,
    when: row.time ? `${dateLabel} ${row.time}` : dateLabel,
  };
}

// BR-53: slide Laporan Jumat tampil otomatis Jumat 10:00 - Sabtu 10:00 waktu masjid. Server
// & masjid pilot sama-sama Asia/Jakarta (lihat catatan serupa di finance.ts) jadi jam lokal
// server dipakai langsung, bukan dihitung ulang per-mosque timezone.
function fridayReportWindowDate(now: Date): Date | null {
  const day = now.getDay();
  const hour = now.getHours();
  if (day === 5 && hour >= 10) return now;
  if (day === 6 && hour < 10) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return yesterday;
  }
  return null;
}

function topCategories(
  transactions: { direction: 'in' | 'out'; amount: bigint; categoryName: string }[],
  direction: 'in' | 'out',
  limit: number
): { name: string; amount: number }[] {
  const totals = new Map<string, bigint>();
  for (const t of transactions) {
    if (t.direction !== direction) continue;
    totals.set(t.categoryName, (totals.get(t.categoryName) ?? BigInt(0)) + t.amount);
  }
  return Array.from(totals.entries())
    .sort((a, b) => Number(b[1] - a[1]))
    .slice(0, limit)
    .map(([name, amount]) => ({ name, amount: Number(amount) }));
}

// BR-51/BR-52: cuma data yang diizinkan PRD bagian 7 yang masuk sini — tidak ada transaksi
// satuan, nama donatur, email, HP, atau bukti. BR-53: friday_report null di luar jendelanya.
export async function buildDisplayFeed(mosqueId: bigint) {
  const [mosque, settings, theme, funds, infaqJumatLast, tickers, slides, announcements, committee, weeklyClasses, cctvCameras] =
    await Promise.all([
      prisma.mosque.findUnique({ where: { id: mosqueId } }),
      prisma.tvDisplaySettings.findUnique({ where: { mosqueId } }),
      prisma.displayTheme.findUnique({ where: { mosqueId } }),
      prisma.fund.findMany({ where: { mosqueId, isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.transaction.findFirst({
        where: { mosqueId, status: 'approved', category: { name: 'Infaq Jumat' } },
        orderBy: { trxDate: 'desc' },
      }),
      prisma.contentTicker.findMany({ where: { mosqueId, isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.displaySlide.findMany({
        where: { mosqueId, isActive: true },
        include: { program: true },
        orderBy: { sortOrder: 'asc' },
      }),
      // Fase 3 unifikasi: konten publik pindahan Firestore (announcements/pengurusMasjid/jadwalKajian).
      prisma.announcement.findMany({
        where: { mosqueId, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      prisma.mosqueCommittee.findMany({
        where: { mosqueId },
        orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      }),
      prisma.weeklyClass.findMany({
        where: { mosqueId, isActive: true },
        orderBy: [{ dayOfWeek: 'asc' }, { id: 'asc' }],
      }),
      // Sama pola dengan pengurus/kajian di bawah: disintesis jadi StageItem di client, BUKAN
      // row DisplaySlide — hanya kamera yang di-toggle "sertakan di slide TV" yang ikut rotasi.
      prisma.cctvCamera.findMany({
        where: { mosqueId, isActive: true, includeInSlideRotation: true },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

  if (!mosque) return null;

  const showExpenseDetail = settings?.showExpenseDetail ?? false;
  const fundBalances = await Promise.all(funds.map((f) => computeFundBalance(f.id)));

  const windowFriday = fridayReportWindowDate(new Date());
  let fridayReport = null;
  if (windowFriday) {
    const { start, end } = fridayReportPeriod(windowFriday);
    const report = await computeReportData(mosqueId, start, end);
    const operationalFunds = report.funds.filter((f) => funds.find((fd) => fd.id.toString() === f.fundId)?.type === 'operational');
    const restrictedFunds = report.funds.filter((f) => funds.find((fd) => fd.id.toString() === f.fundId)?.type === 'restricted');
    const sum = (rows: typeof report.funds, key: 'openingBalance' | 'income' | 'expense' | 'closingBalance') =>
      rows.reduce((acc, r) => acc + r[key], BigInt(0));

    fridayReport = {
      period_start: start.toISOString().slice(0, 10),
      period_end: end.toISOString().slice(0, 10),
      opening_balance: Number(sum(operationalFunds, 'openingBalance')),
      income: Number(sum(operationalFunds, 'income')),
      expense: Number(sum(operationalFunds, 'expense')),
      closing_balance: Number(sum(operationalFunds, 'closingBalance')),
      income_top_categories: topCategories(report.transactions, 'in', 5),
      expense_top_categories: showExpenseDetail ? topCategories(report.transactions, 'out', 5) : [],
      restricted_funds: restrictedFunds.map((f) => ({ name: f.fundName, balance: Number(f.closingBalance) })),
    };
  }

  const slideData = await Promise.all(
    slides.map(async (s) => {
      const base = { type: s.type, duration_seconds: s.durationSeconds };
      if (s.type === 'program_progress' && s.program) {
        const progress = await computeProgramProgress(s.program.id);
        return {
          ...base,
          program: {
            name: s.program.name,
            collected: Number(progress.collected),
            target: Number(s.program.fundraisingTarget ?? BigInt(0)),
            used: Number(progress.realized),
            budget: Number(s.program.budget),
          },
        };
      }
      if (s.type === 'media') {
        return {
          ...base,
          media_url: s.mediaPath ? `/api/files/${encodeURIComponent(s.mediaPath)}` : null,
          media_type: s.mediaPath ? guessMediaType(s.mediaPath) : null,
          label: s.label,
          schedule_enabled: s.scheduleEnabled,
          start_time: s.startTime,
          end_time: s.endTime,
        };
      }
      if (s.type === 'announcement') return { ...base, announcement_text: s.announcementText ?? '' };
      return base;
    })
  );

  return {
    generated_at: new Date().toISOString(),
    mosque: {
      name: mosque.name,
      address: mosque.address,
      // logoPath/qrisImagePath (lihat app/manajemen/pengaturan) SUDAH berupa URL lengkap
      // (mis. "/api/files/nama.jpg") dari file-picker — bukan nama file polos, jangan dibungkus lagi.
      logo_url: mosque.logoPath,
      timezone: mosque.timezone,
      qris_url: mosque.qrisImagePath,
      // Fase 2 unifikasi: pindahan Firestore mosque/config — dipakai client /display buat
      // hitung jadwal sholat sendiri (lib/prayer-times.ts), bukan dihitung di server ini
      // (PRD keuangan sengaja tidak mengubah cara hitung jadwal sholat yang sudah ada).
      latitude: mosque.latitude,
      longitude: mosque.longitude,
      calcMethod: mosque.calcMethod,
      iqomahDelays: {
        Fajr: 20, Dhuhr: 10, Asr: 10, Maghrib: 5, Isha: 10,
        ...(mosque.iqomahDelays as object | null),
      },
    },
    // Fase 2 unifikasi: pindahan Firestore settings/display (lib/types.ts DisplaySettings) —
    // dirender apa adanya oleh app/display/page.tsx, bentuknya SENGAJA sama dengan interface lama.
    // (id/mosqueId BigInt dibuang — NextResponse.json tidak bisa serialize BigInt, dan client
    // tidak butuh keduanya sama sekali.)
    theme: theme
      ? {
          backgroundType: theme.backgroundType,
          backgroundColor: theme.backgroundColor,
          backgroundImages: (theme.backgroundImages as string[] | null) ?? [],
          backgroundSlideshowIntervalSec: theme.backgroundSlideshowIntervalSec,
          clockStyle: theme.clockStyle,
          accentColor: theme.accentColor,
          themeId: theme.themeId,
          layoutStyle: theme.layoutStyle,
          adzanDefaultSoundUrl: theme.adzanDefaultSoundUrl,
          adzanSoundByPrayer: theme.adzanSoundByPrayer,
          iqomahBeepUrl: theme.iqomahBeepUrl,
          silentNoticeDurationSec: theme.silentNoticeDurationSec,
          silentNoticeTitle: theme.silentNoticeTitle,
          silentNoticeMessage: theme.silentNoticeMessage,
          kepengurusanEnabled: theme.kepengurusanEnabled,
          committeeDisplayStyle: theme.committeeDisplayStyle,
          kajianEnabled: theme.kajianEnabled,
          kasEnabled: theme.kasEnabled,
          tickerInfoMode: theme.tickerInfoMode,
          haditsFullscreenEnabled: theme.haditsFullscreenEnabled,
          silentNoticeEnabled: theme.silentNoticeEnabled,
          phbiEnabled: theme.phbiEnabled,
          fridayBannerEnabled: theme.fridayBannerEnabled,
          fontScale: theme.fontScale,
          prayerTimesScale: theme.prayerTimesScale,
        }
      : null,
    duties: {
      next_friday: await nextFridayPackage(mosqueId),
      imam: await nextDutyPerson(mosqueId, 'imam'),
      muadzin: await nextDutyPerson(mosqueId, 'muadzin'),
      next_study: await nextStudy(mosqueId),
      // Khusus banner Jumat layout classic/paper — null kalau hari ini tidak ada jadwalnya.
      today_friday: await todayFridayDuty(mosqueId),
    },
    // Fase 3 unifikasi: konten publik pindahan Firestore.
    announcements: announcements.map((a) => ({ text: a.text, isImportant: a.isImportant })),
    committee: committee.map((c) => ({ name: c.name, role: c.role, level: c.level })),
    weekly_classes: weeklyClasses.map((k) => ({
      name: k.name,
      teacher: k.teacher,
      day_of_week: k.dayOfWeek,
      time: k.time,
      place: k.place,
    })),
    content_tickers: tickers.map((t) => ({
      category: t.category,
      arabic: t.arabicText,
      latin: t.latinText,
      translation: t.translation,
    })),
    settings: {
      ticker_mode: settings?.tickerMode ?? 'fund_summary',
      ticker_custom_text: settings?.tickerCustomText ?? null,
      refresh_seconds: settings?.refreshSeconds ?? 60,
    },
    funds: funds.map((f, i) => ({ name: f.name, type: f.type, balance: Number(fundBalances[i]) })),
    last_friday_infaq: infaqJumatLast
      ? { date: infaqJumatLast.trxDate.toISOString().slice(0, 10), amount: Number(infaqJumatLast.amount) }
      : null,
    friday_report: fridayReport,
    slides: slideData,
    // stream_path cuma nama path mediamtx (RTSP url asli tidak pernah keluar ke client) —
    // client susun jadi "/api/display/cctv/<stream_key>/index.m3u8" (lihat cctv-slide.tsx).
    cctv_cameras: cctvCameras.map((c) => ({
      stream_key: c.streamKey,
      name: c.name,
      duration_seconds: c.durationSeconds,
    })),
  };
}
