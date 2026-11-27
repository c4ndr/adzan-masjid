// Instalasi BARU (bukan migrasi): buat data masjid pertama + akun admin (chair) pertama,
// plus baris default DisplayTheme & TvDisplaySettings supaya /display dan /manajemen/tampilan
// langsung bisa dibuka tanpa error "belum ada data". Aman dijalankan ulang — akan menolak
// kalau sudah ada data masjid sama sekali (lihat INSTALL.md langkah "Buat masjid & akun admin").
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const prisma = new PrismaClient();
const rl = createInterface({ input: stdin, output: stdout });

// Tiap pertanyaan bisa dilewati interaktif kalau env var-nya sudah diisi (MOSQUE_NAME,
// MOSQUE_ADDRESS, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD) — berguna buat instalasi otomatis/
// non-interaktif (mis. provisioning image STB) tanpa perlu ketik manual tiap kali.
async function ask(envVar, question, fallback = '') {
  const fromEnv = envVar ? process.env[envVar]?.trim() : '';
  if (fromEnv) return fromEnv;
  const answer = (await rl.question(fallback ? `${question} [${fallback}]: ` : `${question}: `)).trim();
  return answer || fallback;
}

async function main() {
  const existing = await prisma.mosque.count();
  if (existing > 0) {
    console.log('Sudah ada data masjid di database ini — skrip ini cuma untuk instalasi BARU, dihentikan.');
    console.log('Kalau memang mau bikin masjid tambahan secara manual, lakukan lewat Prisma Studio/SQL langsung.');
    return;
  }

  console.log('=== Buat masjid & akun admin pertama ===\n');
  const name = await ask('MOSQUE_NAME', 'Nama masjid', 'Masjid Contoh');
  const address = await ask('MOSQUE_ADDRESS', 'Alamat masjid', '-');
  const adminName = await ask('ADMIN_NAME', 'Nama admin (Anda)', 'Admin');
  const email = await ask('ADMIN_EMAIL', 'Email login admin');
  if (!email || !email.includes('@')) throw new Error('Email tidak valid.');

  let password = await ask('ADMIN_PASSWORD', 'Password login admin, minimal 8 karakter (akan terlihat saat diketik)');
  while (password.length < 8) {
    console.log('Password minimal 8 karakter.');
    password = await ask('', 'Password login admin, minimal 8 karakter (akan terlihat saat diketik)');
  }

  const mosque = await prisma.mosque.create({ data: { name, address } });
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { name: adminName, email, passwordHash, mustResetPassword: false },
  });
  await prisma.member.create({
    data: { mosqueId: mosque.id, userId: user.id, role: 'chair', isActive: true },
  });
  await prisma.displayTheme.create({ data: { mosqueId: mosque.id } });
  await prisma.tvDisplaySettings.create({ data: { mosqueId: mosque.id } });

  console.log(`\nSelesai. Masjid "${mosque.name}" dibuat (id ${mosque.id}).`);
  console.log(`Login di /manajemen/login pakai email: ${email}`);
  console.log('Selanjutnya jalankan: node scripts/seed-tahap2.mjs (isi pos dana & kategori bawaan).');
}

main()
  .catch((err) => {
    console.error('Gagal:', err.message || err);
    process.exit(1);
  })
  .finally(() => {
    rl.close();
    return prisma.$disconnect();
  });
