// Migrasi data lama Tahap 7 (PRD bagian 5.2): konten hadits/niat Firestore -> content_tickers
// MySQL. Dijalankan SEKALI. Tidak menyentuh/menghapus data Firestore sama sekali (cuma dibaca).
//
// Pola baca Firestore lewat REST API publik sama seperti scripts/migrate-tahap1.mjs (rules
// Firestore project ini mengizinkan baca publik, dipakai juga oleh /display yang unauthenticated).
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const HADITS_FIRESTORE_URL =
  'https://firestore.googleapis.com/v1/projects/adzan-masjid/databases/(default)/documents/hadits';

// Hadits.category (lib/types.ts, Firestore) -> ContentTicker.category (Prisma, baru).
const CATEGORY_MAP = {
  hadits: 'hadith',
  doa: 'prayer',
  niat: 'intention',
  pengumuman: 'announcement',
};

function fieldValue(field) {
  if (!field) return null;
  if ('stringValue' in field) return field.stringValue;
  if ('booleanValue' in field) return field.booleanValue;
  if ('integerValue' in field) return Number(field.integerValue);
  return null;
}

async function main() {
  const mosque = await prisma.mosque.findFirst();
  if (!mosque) {
    console.log('Belum ada data masjid di MySQL — jalankan migrasi Tahap 1 dulu.');
    return;
  }

  const existing = await prisma.contentTicker.count({ where: { mosqueId: mosque.id } });
  if (existing > 0) {
    console.log(`Sudah ada ${existing} content_tickers untuk masjid ini — migrasi dibatalkan supaya tidak dobel.`);
    return;
  }

  const res = await fetch(HADITS_FIRESTORE_URL);
  if (!res.ok) throw new Error(`Gagal baca koleksi hadits dari Firestore: HTTP ${res.status}`);
  const data = await res.json();
  const docs = data.documents ?? [];

  const items = docs
    .map((d) => {
      const f = d.fields ?? {};
      return {
        text: fieldValue(f.text) ?? '',
        source: fieldValue(f.source) ?? '',
        category: fieldValue(f.category) ?? 'hadits',
        active: fieldValue(f.active) ?? true,
        order: fieldValue(f.order) ?? 0,
      };
    })
    .sort((a, b) => a.order - b.order);

  let created = 0;
  const perCategoryCount = { hadith: 0, prayer: 0, intention: 0, announcement: 0 };

  for (const item of items) {
    const category = CATEGORY_MAP[item.category] ?? 'hadith';
    // Sama seperti rendering lama (app/display/page.tsx: `h.text + (h.source ? ' - ' + h.source : '')`)
    // — supaya teks yang tampil di TV persis sama setelah pindah sumber data.
    const translation = item.source ? `${item.text} — ${item.source}` : item.text;

    await prisma.contentTicker.create({
      data: {
        mosqueId: mosque.id,
        category,
        translation,
        isActive: item.active,
        sortOrder: perCategoryCount[category],
      },
    });
    perCategoryCount[category] += 1;
    created += 1;
  }

  await prisma.auditLog.create({
    data: {
      mosqueId: mosque.id,
      action: 'migration.tahap7_hadits_completed',
      entityType: 'content_ticker',
      after: { migratedCount: created },
    },
  });

  console.log(`Migrasi selesai: ${created} konten ticker dipindah dari Firestore "hadits" ke MySQL content_tickers.`);
}

main()
  .catch((err) => {
    console.error('Migrasi gagal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
