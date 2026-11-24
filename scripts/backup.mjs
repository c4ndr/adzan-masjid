// Backup data produksi (Firestore + folder upload) ke disk lokal.
// Dipakai manual (Tahap 0 audit PRD) dan bisa dijadwalkan cron untuk backup harian.
//
// CATATAN PENTING: script ini baca Firestore lewat REST API publik (tanpa kredensial),
// karena firestore.rules saat ini masih "allow read: if true" di semua koleksi (lihat
// temuan keamanan Tahap 0) dan server ini belum punya kredensial Admin SDK (ADC) yang
// valid. SETELAH rules diperbaiki (jadi butuh login), script ini harus diganti pakai
// service-account key (lihat laporan Tahap 0 - butuh keputusan pemilik) supaya backup
// otomatis tetap bisa jalan.
const PROJECT_ID = 'adzan-masjid';
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

import { mkdir, writeFile, cp, stat } from 'fs/promises';
import path from 'path';

const UPLOADS_DIR = '/home/candra/adzan-masjid-uploads';
const BACKUP_ROOT = '/home/candra/adzan-masjid-backups';

const COLLECTIONS = [
  'mosque',
  'settings',
  'users',
  'meta',
  'announcements',
  'hadits',
  'kas',
  'petugasJumat',
  'jadwalKajian',
  'slides',
  'pengurusMasjid',
];

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

// Decode format value bertipe Firestore REST ({stringValue:...}, {mapValue:{fields:{...}}}, dst)
// jadi objek JS biasa, supaya file backup-nya langsung terbaca manusia.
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

async function fetchCollection(name) {
  const docs = [];
  let pageToken;
  do {
    const url = new URL(`${BASE_URL}/${name}`);
    url.searchParams.set('pageSize', '300');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Gagal ambil koleksi ${name}: HTTP ${res.status}`);
    const json = await res.json();
    for (const doc of json.documents || []) {
      const id = doc.name.split('/').pop();
      docs.push({ id, ...decodeFields(doc.fields || {}) });
    }
    pageToken = json.nextPageToken;
  } while (pageToken);
  return docs;
}

// firestore.rules cuma izinkan baca dokumen meta/bootstrap secara spesifik (bukan list koleksi
// meta/* secara umum), jadi diambil langsung by-path, bukan lewat fetchCollection().
async function fetchDoc(docPath) {
  const res = await fetch(`${BASE_URL}/${docPath}`);
  if (!res.ok) throw new Error(`Gagal ambil dokumen ${docPath}: HTTP ${res.status}`);
  const doc = await res.json();
  const id = doc.name.split('/').pop();
  return [{ id, ...decodeFields(doc.fields || {}) }];
}

async function main() {
  const dest = path.join(BACKUP_ROOT, timestamp());
  const firestoreDir = path.join(dest, 'firestore');
  await mkdir(firestoreDir, { recursive: true });

  const summary = [];
  for (const name of COLLECTIONS) {
    try {
      const docs = name === 'meta' ? await fetchDoc('meta/bootstrap') : await fetchCollection(name);
      await writeFile(path.join(firestoreDir, `${name}.json`), JSON.stringify(docs, null, 2));
      summary.push(`${name}: ${docs.length} dokumen`);
    } catch (err) {
      // Koleksi "users" sengaja dikunci (butuh login) di firestore.rules — tidak bisa dibaca
      // lewat REST publik tanpa token. Lihat laporan Tahap 0: perlu service-account key untuk
      // backup penuh & terjadwal ke depannya.
      summary.push(`${name}: GAGAL (${err.message})`);
    }
  }

  const uploadsDest = path.join(dest, 'uploads');
  const uploadsStat = await stat(UPLOADS_DIR).catch(() => null);
  if (uploadsStat) {
    await cp(UPLOADS_DIR, uploadsDest, { recursive: true });
    summary.push(`uploads: disalin dari ${UPLOADS_DIR}`);
  }

  console.log(`Backup selesai -> ${dest}`);
  summary.forEach((s) => console.log(`  - ${s}`));
}

main().catch((err) => {
  console.error('Backup gagal:', err);
  process.exit(1);
});
