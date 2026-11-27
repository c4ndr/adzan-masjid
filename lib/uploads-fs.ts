import path from 'path';

// Bisa dioverride lewat env UPLOADS_DIR (instalasi di mesin lain, user beda dari "candra") —
// default tetap path lama supaya deployment yang sudah jalan tidak perlu ubah .env sama sekali.
export const UPLOADS_DIR = process.env.UPLOADS_DIR || '/home/candra/adzan-masjid-uploads';

// Null kalau relPath (dari user, lewat query/form/URL) mencoba keluar dari UPLOADS_DIR lewat
// "..", symlink trick, dsb. Beda dari pengecekan file tunggal: folder root ("") sah-sah saja,
// jadi resolved === UPLOADS_DIR persis juga dianggap valid, bukan cuma yang di bawahnya.
export function resolveUploadPath(relPath: string): string | null {
  const resolved = path.resolve(UPLOADS_DIR, relPath || '.');
  if (resolved !== UPLOADS_DIR && !resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

// Karakter di luar daftar ini (termasuk "/" dan "..") diganti "_" supaya nama file/folder tidak
// bisa keluar dari UPLOADS_DIR dan tetap aman dipakai di URL/filesystem, tapi tetap terbaca manusia.
export function sanitizeEntryName(originalName: string, fallback: string): string {
  const base = path.basename(originalName).normalize('NFC');
  const cleaned = base.replace(/[^a-zA-Z0-9 ._-]/g, '_').replace(/^\.+/, '').trim();
  return cleaned || fallback;
}

// Gabungkan segmen folder (dipisah "/", dari query/form) + nama file jadi satu URL
// "/api/files/a/b/nama.jpg" — tiap segmen di-encode sendiri-sendiri supaya "/" antar folder
// tidak ikut ter-encode (route catch-all app/api/files/[...path] yang memecahnya lagi).
export function buildFileUrl(folderRelPath: string, fileName: string): string {
  const segments = [...folderRelPath.split('/').filter(Boolean), fileName];
  return `/api/files/${segments.map(encodeURIComponent).join('/')}`;
}
