import { createHmac, timingSafeEqual } from 'crypto';

const EXPIRY_MS = 10 * 60 * 1000; // BR 8.9: tautan file privat kedaluwarsa 10 menit

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET belum diset');
  return s;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

// "kind" mengikat token ke SATU jenis resource (attachment / asset-photo / waqf-document, dst)
// supaya token yang sah untuk id=5 di satu tabel tidak bisa dipakai ulang buat id=5 di tabel
// lain (keduanya diserve lewat endpoint berbeda, tapi tanpa "kind" verifikasi tidak tahu bedanya).
export function signPrivateFileAccess(kind: string, id: bigint): string {
  const expires = Date.now() + EXPIRY_MS;
  const payload = `${kind}.${id}.${expires}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyPrivateFileAccess(kind: string, token: string): bigint | null {
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [tokenKind, idStr, expiresStr, sig] = parts;
  if (tokenKind !== kind) return null;

  const payload = `${tokenKind}.${idStr}.${expiresStr}`;
  const expected = sign(payload);

  if (expected.length !== sig.length) return null;
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;

  const expires = Number(expiresStr);
  if (!Number.isFinite(expires) || Date.now() > expires) return null;

  try {
    return BigInt(idStr);
  } catch {
    return null;
  }
}

// Dipanggil SETELAH hak akses dicek (role boleh lihat lampiran, member masjid yang benar) —
// tautan yang dihasilkan sendiri yang jadi "tiket" 10 menit, tidak perlu cek sesi lagi tiap
// <img>/<a> memuatnya (sesuai BR 8.9: "kedaluwarsa 10 menit, setelah cek hak akses").
export function signAttachmentAccess(attachmentId: bigint): string {
  return signPrivateFileAccess('attachment', attachmentId);
}

export function verifyAttachmentAccess(token: string): bigint | null {
  return verifyPrivateFileAccess('attachment', token);
}
