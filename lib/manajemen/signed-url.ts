import { createHmac, timingSafeEqual } from 'crypto';

const EXPIRY_MS = 10 * 60 * 1000; // BR 8.9: tautan bukti kedaluwarsa 10 menit

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET belum diset');
  return s;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

// Dipanggil SETELAH hak akses dicek (role boleh lihat lampiran, member masjid yang benar) —
// tautan yang dihasilkan sendiri yang jadi "tiket" 10 menit, tidak perlu cek sesi lagi tiap
// <img>/<a> memuatnya (sesuai BR 8.9: "kedaluwarsa 10 menit, setelah cek hak akses").
export function signAttachmentAccess(attachmentId: bigint): string {
  const expires = Date.now() + EXPIRY_MS;
  const payload = `${attachmentId}.${expires}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAttachmentAccess(token: string): bigint | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [idStr, expiresStr, sig] = parts;
  const payload = `${idStr}.${expiresStr}`;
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
