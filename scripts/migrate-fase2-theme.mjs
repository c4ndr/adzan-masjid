// Migrasi data lama Fase 2 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md):
// Firestore mosque/config (lat/long/calcMethod/iqomahDelays) -> Mosque, dan Firestore
// settings/display (DisplaySettings) -> DisplayTheme. Dijalankan SEKALI. Tidak menyentuh/
// menghapus data Firestore sama sekali (cuma dibaca).
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'https://firestore.googleapis.com/v1/projects/adzan-masjid/databases/(default)/documents';

// Sama seperti scripts/backup.mjs (Tahap 0) — decode format value bertipe Firestore REST.
function decodeValue(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  return v;
}
function decodeFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) out[k] = decodeValue(v);
  return out;
}
async function fetchDoc(path) {
  const res = await fetch(`${BASE_URL}/${path}`);
  if (!res.ok) throw new Error(`Gagal baca ${path}: HTTP ${res.status}`);
  const doc = await res.json();
  return decodeFields(doc.fields || {});
}

async function main() {
  const mosque = await prisma.mosque.findFirst();
  if (!mosque) {
    console.log('Belum ada data masjid di MySQL — jalankan migrasi Tahap 1 dulu.');
    return;
  }

  if (mosque.latitude != null) {
    console.log('Mosque.latitude sudah terisi — migrasi dibatalkan supaya tidak menimpa data yang mungkin sudah diubah manual.');
    return;
  }

  const cfg = await fetchDoc('mosque/config');
  const updatedMosque = await prisma.mosque.update({
    where: { id: mosque.id },
    data: {
      latitude: typeof cfg.latitude === 'number' ? cfg.latitude : null,
      longitude: typeof cfg.longitude === 'number' ? cfg.longitude : null,
      calcMethod: typeof cfg.calcMethod === 'number' ? cfg.calcMethod : 20,
      iqomahDelays: cfg.iqomahDelays && typeof cfg.iqomahDelays === 'object' ? cfg.iqomahDelays : null,
    },
  });
  console.log(`Mosque lokasi+iqomah diisi: lat=${updatedMosque.latitude}, long=${updatedMosque.longitude}, calcMethod=${updatedMosque.calcMethod}`);

  const existingTheme = await prisma.displayTheme.findUnique({ where: { mosqueId: mosque.id } });
  if (existingTheme) {
    console.log('DisplayTheme sudah ada untuk masjid ini — bagian tema dibatalkan supaya tidak menimpa, tapi lokasi masjid di atas tetap diisi.');
    return;
  }

  const s = await fetchDoc('settings/display');
  // backgroundImageUrl = field lama (tunggal) sebelum ada backgroundImages (array) — sama
  // kompatibilitas yang dipakai app/admin/tampilan & background/page.tsx lama.
  const backgroundImages = Array.isArray(s.backgroundImages)
    ? s.backgroundImages
    : s.backgroundImageUrl
      ? [s.backgroundImageUrl]
      : [];

  const theme = await prisma.displayTheme.create({
    data: {
      mosqueId: mosque.id,
      backgroundType: s.backgroundType ?? 'color',
      backgroundColor: s.backgroundColor ?? '#0f172a',
      backgroundImages,
      backgroundSlideshowIntervalSec: s.backgroundSlideshowIntervalSec ?? 15,
      clockStyle: s.clockStyle ?? 'digital',
      accentColor: s.accentColor ?? '#22c55e',
      themeId: s.themeId ?? 'custom',
      layoutStyle: s.layoutStyle ?? 'classic',
      adzanDefaultSoundUrl: s.adzanDefaultSoundUrl || null,
      adzanSoundByPrayer: s.adzanSoundByPrayer ?? null,
      iqomahBeepUrl: s.iqomahBeepUrl || null,
      qrisEnabled: s.qrisEnabled ?? false,
      qrisLabel: s.qrisLabel ?? 'Scan untuk Donasi',
      silentNoticeDurationSec: s.silentNoticeDurationSec ?? 90,
      silentNoticeTitle: s.silentNoticeTitle ?? 'Harap Tenang',
      silentNoticeMessage:
        (s.silentNoticeMessage ?? 'Sholat akan segera dimulai. Mohon nonaktifkan atau silent HP Anda.').slice(0, 500),
      kepengurusanEnabled: s.kepengurusanEnabled ?? true,
      kepengurusanDisplayMode: s.kepengurusanDisplayMode ?? 'slideshow',
      kajianEnabled: s.kajianEnabled ?? true,
      kajianDisplayMode: s.kajianDisplayMode ?? 'slideshow',
      kasEnabled: s.kasEnabled ?? true,
      fontScale: s.fontScale ?? 1,
      prayerTimesScale: s.prayerTimesScale ?? 1,
    },
  });
  console.log(`DisplayTheme dibuat (id ${theme.id}), layoutStyle=${theme.layoutStyle}, themeId=${theme.themeId}`);

  // qrisImageUrl lama (Firestore) disatukan ke Mosque.qrisImagePath (PRD keuangan) — SATU
  // gambar QRIS saja per masjid, bukan dua. Cuma diisi kalau Mosque.qrisImagePath masih kosong,
  // supaya tidak menimpa yang sudah diatur lewat /manajemen/pengaturan.
  if (s.qrisImageUrl && !mosque.qrisImagePath) {
    await prisma.mosque.update({ where: { id: mosque.id }, data: { qrisImagePath: s.qrisImageUrl } });
    console.log(`Mosque.qrisImagePath diisi dari qrisImageUrl lama: ${s.qrisImageUrl}`);
  }

  await prisma.auditLog.create({
    data: {
      mosqueId: mosque.id,
      action: 'migration.fase2_theme_completed',
      entityType: 'display_theme',
      entityId: theme.id.toString(),
    },
  });

  console.log('Migrasi Fase 2 selesai.');
}

main()
  .catch((err) => {
    console.error('Migrasi gagal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
