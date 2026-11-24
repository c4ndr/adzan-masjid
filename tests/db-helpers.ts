import { prisma } from '@/lib/db';

// Urutan hapus harus ikut arah foreign key (anak dulu baru induk) — database test ini
// SELALU kosong di awal (lihat npm run test:db:push), helper ini cuma buat bersih-bersih
// ANTAR test case di file yang sama.
export async function resetDb() {
  await prisma.auditLog.deleteMany();
  await prisma.passwordReset.deleteMany();
  await prisma.session.deleteMany();
  await prisma.member.deleteMany();
  await prisma.user.deleteMany();
  await prisma.mosque.deleteMany();
}

export { prisma };
