// Isi pos dana & kategori bawaan (PRD 5.1) untuk masjid yang sudah ada dari migrasi Tahap 1.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const mosque = await prisma.mosque.findFirst();
  if (!mosque) throw new Error('Belum ada data masjid — jalankan migrasi Tahap 1 dulu.');

  const fundsBefore = await prisma.fund.count({ where: { mosqueId: mosque.id } });
  if (fundsBefore > 0) {
    console.log('Pos dana sudah ada, tidak diisi ulang.');
    return;
  }

  await prisma.fund.createMany({
    data: [
      { mosqueId: mosque.id, name: 'Kas Umum', type: 'operational', sortOrder: 0 },
      { mosqueId: mosque.id, name: 'Pembangunan', type: 'restricted', sortOrder: 1 },
      { mosqueId: mosque.id, name: 'Zakat', type: 'restricted', sortOrder: 2 },
      { mosqueId: mosque.id, name: 'Yatim & Dhuafa', type: 'restricted', sortOrder: 3 },
      { mosqueId: mosque.id, name: 'Wakaf', type: 'restricted', sortOrder: 4 },
    ],
  });

  const incomeNames = ['Infaq Jumat', 'Donasi', 'Zakat Mal', 'Zakat Fitrah', 'Wakaf Tunai', 'Lainnya'];
  const expenseNames = [
    'Utilitas (Listrik/Air)',
    'Dakwah & Kajian',
    'Material Bangunan',
    'Santunan',
    'Perawatan',
    'Honor',
    'Lainnya',
  ];

  await prisma.category.createMany({
    data: [
      ...incomeNames.map((name) => ({ mosqueId: mosque.id, direction: 'in', name })),
      ...expenseNames.map((name) => ({ mosqueId: mosque.id, direction: 'out', name })),
      { mosqueId: mosque.id, direction: 'in', name: 'Transfer antar pos', isSystem: true },
      { mosqueId: mosque.id, direction: 'out', name: 'Transfer antar pos', isSystem: true },
      { mosqueId: mosque.id, direction: 'in', name: 'Koreksi', isSystem: true },
      { mosqueId: mosque.id, direction: 'out', name: 'Koreksi', isSystem: true },
    ],
  });

  console.log(`Pos dana & kategori dibuat untuk masjid ${mosque.name} (id ${mosque.id}).`);
}

main()
  .catch((err) => {
    console.error('Gagal seed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
