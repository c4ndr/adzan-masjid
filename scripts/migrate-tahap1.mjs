// Migrasi data lama Tahap 1 (PRD bagian 5.2): masjid pertama + akun admin lama -> MySQL.
// Dijalankan SEKALI. Tidak menyentuh/menghapus data Firestore sama sekali (cuma dibaca).
//
// Akun yang dipindah diambil dari `firebase auth:export` (dijalankan manual sebelum ini,
// hasilnya TIDAK disimpan di sini — cuma email yang dipakai, bukan hash password Firebase-nya,
// karena formatnya tidak kompatibel dan PRD memang minta sistem password baru). Setiap akun
// dapat tautan atur-password baru (lihat ringkasan di akhir skrip).
import { PrismaClient } from '@prisma/client';
import { randomBytes, createHash } from 'crypto';

const prisma = new PrismaClient();

const MOSQUE_FIRESTORE_URL =
  'https://firestore.googleapis.com/v1/projects/adzan-masjid/databases/(default)/documents/mosque/config';

// uid Firestore sengaja tidak disimpan di MySQL (model baru pakai id sendiri) — cuma dipakai
// di sini untuk penanda siapa bootstrap admin lama.
const LEGACY_USERS = [
  { email: 'candra.lesmana089@gmail.com', name: 'Candra', role: 'chair' },
  { email: 'aqilahasna789@gmail.com', name: 'Aqila Hasna', role: 'viewer' },
  { email: 'wahyuabdul2310@gmail.com', name: 'Wahyu Abdul', role: 'viewer' },
];

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function createResetToken(userId) {
  const token = randomBytes(32).toString('base64url');
  await prisma.passwordReset.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  });
  return token;
}

async function main() {
  const existingMosque = await prisma.mosque.findFirst();
  if (existingMosque) {
    console.log('Sudah ada data masjid di MySQL — migrasi dibatalkan supaya tidak dobel. Hapus manual dulu kalau mau ulang.');
    return;
  }

  const res = await fetch(MOSQUE_FIRESTORE_URL);
  if (!res.ok) throw new Error(`Gagal baca mosque/config dari Firestore: HTTP ${res.status}`);
  const doc = await res.json();
  const f = doc.fields;

  const mosque = await prisma.mosque.create({
    data: {
      name: f.name?.stringValue ?? 'Masjid',
      address: f.address?.stringValue ?? '',
      logoPath: f.logoUrl?.stringValue || null,
    },
  });
  console.log(`Masjid dibuat: ${mosque.name} (id ${mosque.id})`);

  const links = [];
  for (const legacy of LEGACY_USERS) {
    const user = await prisma.user.create({
      data: {
        name: legacy.name,
        email: legacy.email,
        passwordHash: `unset:${randomBytes(16).toString('hex')}`,
        mustResetPassword: true,
      },
    });
    await prisma.member.create({ data: { mosqueId: mosque.id, userId: user.id, role: legacy.role } });
    const token = await createResetToken(user.id);
    links.push({ email: legacy.email, role: legacy.role, link: `/manajemen/reset-password?token=${token}` });
  }

  await prisma.auditLog.create({
    data: {
      mosqueId: mosque.id,
      action: 'migration.tahap1_completed',
      entityType: 'mosque',
      entityId: mosque.id.toString(),
      after: { migratedUsers: LEGACY_USERS.map((u) => u.email) },
    },
  });

  console.log('\nTautan atur password (berlaku 60 menit sejak sekarang, cuma tampil sekali di sini):');
  for (const l of links) console.log(`  - ${l.email} (${l.role}): ${l.link}`);
}

main()
  .catch((err) => {
    console.error('Migrasi gagal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
