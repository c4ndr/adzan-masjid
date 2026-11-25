// Migrasi data lama Fase 3 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md):
// Firestore announcements -> Announcement, pengurusMasjid -> MosqueCommittee,
// jadwalKajian -> WeeklyClass, petugasJumat -> DutySchedule (3 baris/tanggal: khatib/muroqi/
// muadzin). Dijalankan SEKALI. Tidak menyentuh/menghapus data Firestore (cuma dibaca).
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'https://firestore.googleapis.com/v1/projects/adzan-masjid/databases/(default)/documents';

// DAYS_OF_WEEK lib/types.ts — indeks 0 = Ahad, sama dengan JS getDay().
const DAYS_OF_WEEK = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];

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

// Kolom DATE MySQL tidak punya zona waktu — anchor ke UTC midnight dari tanggal KALENDER-nya
// (pola sama dengan lib/manajemen/date-utils.ts utcDateOnly).
function utcDateOnlyFromMs(ms) {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

async function main() {
  const mosque = await prisma.mosque.findFirst();
  if (!mosque) {
    console.log('Belum ada data masjid di MySQL — jalankan migrasi Tahap 1 dulu.');
    return;
  }

  const [existingAnn, existingCom, existingCls] = await Promise.all([
    prisma.announcement.count({ where: { mosqueId: mosque.id } }),
    prisma.mosqueCommittee.count({ where: { mosqueId: mosque.id } }),
    prisma.weeklyClass.count({ where: { mosqueId: mosque.id } }),
  ]);
  if (existingAnn + existingCom + existingCls > 0) {
    console.log('Sudah ada data konten publik di MySQL — migrasi dibatalkan supaya tidak dobel.');
    return;
  }

  // 1. Pengumuman
  const announcements = (await fetchCollection('announcements')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const [i, a] of announcements.entries()) {
    await prisma.announcement.create({
      data: { mosqueId: mosque.id, text: a.text ?? '', isActive: a.active ?? true, sortOrder: i },
    });
  }
  console.log(`Pengumuman dipindah: ${announcements.length}`);

  // 2. Kepengurusan masjid
  const committee = (await fetchCollection('pengurusMasjid')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const [i, c] of committee.entries()) {
    await prisma.mosqueCommittee.create({
      data: { mosqueId: mosque.id, name: c.name ?? '', role: c.role ?? '', sortOrder: c.order ?? i },
    });
  }
  console.log(`Pengurus masjid dipindah: ${committee.length}`);

  // 3. Jadwal kajian mingguan
  const classes = await fetchCollection('jadwalKajian');
  for (const [i, k] of classes.entries()) {
    const dayIdx = DAYS_OF_WEEK.indexOf(k.day);
    await prisma.weeklyClass.create({
      data: {
        mosqueId: mosque.id,
        name: k.name ?? '',
        teacher: k.teacher || null,
        dayOfWeek: dayIdx >= 0 ? dayIdx : 0,
        time: k.time ?? '',
        place: k.place || null,
        isActive: k.active ?? true,
        sortOrder: i,
      },
    });
  }
  console.log(`Jadwal kajian dipindah: ${classes.length}`);

  // 4. Petugas Jumat -> duty_schedules (1 dokumen jadi s/d 3 baris: khatib, muroqi, muadzin)
  const jumat = await fetchCollection('petugasJumat');
  let dutyRows = 0;
  for (const p of jumat) {
    if (!p.date) continue;
    const date = utcDateOnlyFromMs(p.date);
    for (const [type, person] of [
      ['friday_khatib', p.khotib],
      ['muroqi', p.muroqi],
      ['muadzin', p.muadzin],
    ]) {
      if (!person) continue;
      // Hindari dobel kalau skrip dijalankan ulang / jadwal sudah diisi manual di /manajemen/jadwal.
      const already = await prisma.dutySchedule.findFirst({
        where: { mosqueId: mosque.id, type, date, personName: person },
      });
      if (already) continue;
      await prisma.dutySchedule.create({
        data: { mosqueId: mosque.id, type, date, personName: person },
      });
      dutyRows += 1;
    }
  }
  console.log(`Petugas Jumat dipindah: ${jumat.length} tanggal -> ${dutyRows} baris jadwal petugas`);

  await prisma.auditLog.create({
    data: {
      mosqueId: mosque.id,
      action: 'migration.fase3_konten_completed',
      entityType: 'mosque',
      entityId: mosque.id.toString(),
      after: {
        announcements: announcements.length,
        committee: committee.length,
        weeklyClasses: classes.length,
        dutyRows,
      },
    },
  });

  console.log('Migrasi Fase 3 selesai.');
}

main()
  .catch((err) => {
    console.error('Migrasi gagal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
