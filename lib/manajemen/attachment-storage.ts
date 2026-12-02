import { randomBytes } from 'crypto';
import { mkdir, writeFile, readFile, unlink } from 'fs/promises';
import path from 'path';
import type { AllowedAttachmentType } from '@/lib/manajemen/file-validation';

// Folder TERPISAH dari UPLOADS_DIR (lib/uploads-fs.ts, dipakai /api/files, publik untuk media
// TV/logo/QRIS) — bukti transaksi & dokumen wakaf PRIVAT, tidak pernah diserve langsung lewat
// path publik mana pun (BR 8.8 "simpan di luar folder publik"). Bisa dioverride lewat env
// ATTACHMENTS_DIR (instalasi di mesin lain) — default tetap path lama.
export const ATTACHMENTS_DIR = process.env.ATTACHMENTS_DIR || '/home/candra/adzan-masjid-attachments';

const EXT_BY_MIME: Record<AllowedAttachmentType, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

// Nama file ACAK (bukan nama asli) — beda dari media TV di /api/files yang sengaja pakai
// nama asli atas permintaan pemilik; bukti transaksi masuk kategori sensitif PRD 8.8 yang
// eksplisit minta nama diganti acak.
export async function saveAttachment(bytes: Uint8Array, mimeType: AllowedAttachmentType): Promise<{ filePath: string }> {
  await mkdir(ATTACHMENTS_DIR, { recursive: true });
  const fileName = `${randomBytes(24).toString('hex')}${EXT_BY_MIME[mimeType]}`;
  const filePath = path.join(ATTACHMENTS_DIR, fileName);
  await writeFile(filePath, bytes);
  return { filePath };
}

export async function readAttachment(filePath: string): Promise<Buffer> {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(ATTACHMENTS_DIR + path.sep)) {
    throw new Error('Path lampiran tidak valid');
  }
  return readFile(resolved);
}

// Dipakai saat transaksi/pos dana dihapus permanen — file fisiknya ikut dibuang. Baris DB
// (sumber kebenaran status hapus) selalu dihapus duluan di satu transaksi DB; ini dipanggil
// SETELAH itu commit, jadi kalaupun unlink gagal (file sudah hilang dll) tidak membatalkan
// penghapusan datanya, cukup diabaikan.
export async function deleteAttachment(filePath: string): Promise<void> {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(ATTACHMENTS_DIR + path.sep)) return;
  await unlink(resolved).catch(() => {});
}
