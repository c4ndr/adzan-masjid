import { prisma } from '@/lib/db';

// INSIDEN 25 Nov 2026: resetDb() sempat terjalankan terhadap database PRODUKSI (bukan
// adzan_masjid_test) saat sistem sedang berat — kombinasi env var dotenv-cli + auto-load
// .env milik Prisma Client ternyata bisa bentrok, dan tidak ada apa pun yang mencegahnya
// waktu itu. Seluruh data produksi terhapus, sudah dipulihkan dari backup + migrasi ulang
// Firestore. GUARD INI WAJIB ADA SELAMANYA — jangan dihapus demi "lebih cepat" atau alasan
// apa pun: pastikan koneksi BENAR-BENAR ke database test (nama diakhiri "_test") sebelum
// menghapus SATU baris pun. Kalau salah, lempar error — JANGAN diam-diam skip.
async function assertConnectedToTestDatabase() {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT DATABASE() as db`;
  if (!db || !db.endsWith('_test')) {
    throw new Error(
      `resetDb() DIBLOKIR: koneksi database saat ini adalah "${db}", BUKAN database test ` +
        `(harus diakhiri "_test"). Ini kemungkinan DATABASE_URL salah arah ke produksi — ` +
        `JANGAN lanjutkan tanpa memeriksa env var. Lihat insiden 25 Nov 2026.`
    );
  }
}

// Urutan hapus harus ikut arah foreign key (anak dulu baru induk) — database test ini
// SELALU kosong di awal (lihat npm run test:db:push), helper ini cuma buat bersih-bersih
// ANTAR test case di file yang sama.
export async function resetDb() {
  await assertConnectedToTestDatabase();
  await prisma.auditLog.deleteMany();
  await prisma.reportLink.deleteMany();
  await prisma.transactionAttachment.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.displaySlide.deleteMany();
  await prisma.tvDisplaySettings.deleteMany();
  await prisma.displayTheme.deleteMany();
  await prisma.contentTicker.deleteMany();
  await prisma.displayDevice.deleteMany();
  await prisma.displayPairingCode.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.mosqueCommittee.deleteMany();
  await prisma.weeklyClass.deleteMany();
  await prisma.program.deleteMany();
  await prisma.category.deleteMany();
  await prisma.fund.deleteMany();
  await prisma.assetHistory.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.waqfDocument.deleteMany();
  await prisma.dutySchedule.deleteMany();
  await prisma.passwordReset.deleteMany();
  await prisma.session.deleteMany();
  await prisma.member.deleteMany();
  await prisma.user.deleteMany();
  await prisma.mosque.deleteMany();
}

export { prisma };
