// Migrasi data lama Fase 4 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md):
// Firestore "slides" (media + jadwal jam tayang manual) -> DisplaySlide (type='media').
// Dijalankan SEKALI. Tidak menyentuh/menghapus data Firestore atau file di
// /home/candra/adzan-masjid-uploads (file-filenya dipakai apa adanya — mediaUrl lama sudah
// berupa "/api/files/<nama file>", di folder YANG SAMA dipakai saveDisplayMedia Tahap 7).
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'https://firestore.googleapis.com/v1/projects/adzan-masjid/databases/(default)/documents';

function decodeValue(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  return v;
}
function decodeFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) out[k] = decodeValue(v);
  return out;
}
async function fetchCollection(name) {
  const res = await fetch(`${BASE_URL}/${name}`);
  if (!res.ok) throw new Error(`Gagal baca ${name}: HTTP ${res.status}`);
  const data = await res.json();
  return (data.documents ?? []).map((d) => decodeFields(d.fields || {}));
}

async function main() {
  const mosque = await prisma.mosque.findFirst();
  if (!mosque) {
    console.log('Belum ada data masjid di MySQL — jalankan migrasi Tahap 1 dulu.');
    return;
  }

  const existing = await prisma.displaySlide.count({ where: { mosqueId: mosque.id, type: 'media' } });
  if (existing > 0) {
    console.log(`Sudah ada ${existing} slide media di MySQL — migrasi dibatalkan supaya tidak dobel.`);
    return;
  }

  const slides = (await fetchCollection('slides')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const baseSortOrder = await prisma.displaySlide.count({ where: { mosqueId: mosque.id } });

  let moved = 0;
  for (const [i, s] of slides.entries()) {
    // mediaUrl lama format "/api/files/<nama>" — mediaPath cuma nama filenya (lihat komentar
    // lib/manajemen/display.ts: feed selalu prepend "/api/files/" sendiri).
    const mediaUrl = s.mediaUrl ?? s.imageUrl ?? '';
    const mediaPath = mediaUrl.replace(/^\/api\/files\//, '');
    if (!mediaPath) continue;

    await prisma.displaySlide.create({
      data: {
        mosqueId: mosque.id,
        type: 'media',
        isActive: s.active ?? true,
        sortOrder: baseSortOrder + i,
        mediaPath,
        label: s.label || null,
        scheduleEnabled: s.scheduleEnabled ?? false,
        startTime: s.scheduleEnabled ? s.startTime || null : null,
        endTime: s.scheduleEnabled ? s.endTime || null : null,
      },
    });
    moved += 1;
  }
  console.log(`Slide media dipindah: ${moved} dari ${slides.length} dokumen Firestore.`);

  await prisma.auditLog.create({
    data: {
      mosqueId: mosque.id,
      action: 'migration.fase4_slides_completed',
      entityType: 'display_slide',
      after: { moved },
    },
  });

  console.log('Migrasi Fase 4 selesai.');
}

main()
  .catch((err) => {
    console.error('Migrasi gagal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
