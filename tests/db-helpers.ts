import { prisma } from '@/lib/db';

// Urutan hapus harus ikut arah foreign key (anak dulu baru induk) — database test ini
// SELALU kosong di awal (lihat npm run test:db:push), helper ini cuma buat bersih-bersih
// ANTAR test case di file yang sama.
export async function resetDb() {
  await prisma.auditLog.deleteMany();
  await prisma.reportLink.deleteMany();
  await prisma.transactionAttachment.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.displaySlide.deleteMany();
  await prisma.tvDisplaySettings.deleteMany();
  await prisma.displayTheme.deleteMany();
  await prisma.contentTicker.deleteMany();
  await prisma.displayDevice.deleteMany();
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
