// BR 8.8: validasi tipe file dari ISI file (magic bytes), bukan ekstensi nama file — supaya
// file ".php" yang di-rename jadi ".jpg" tetap ditolak. Cuma 4 tipe ini yang PRD izinkan
// untuk bukti transaksi/foto aset/dokumen wakaf (video TV media diatur terpisah di /api/files).
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (gambar/pdf)

export type AllowedAttachmentType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export function sniffFileType(bytes: Uint8Array): AllowedAttachmentType | null {
  if (bytes.length < 12) return null;

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  const isRiff = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  const isWebp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (isRiff && isWebp) return 'image/webp';

  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export function validateAttachmentFile(bytes: Uint8Array): { ok: true; mimeType: AllowedAttachmentType } | { ok: false; error: string } {
  if (bytes.length === 0) return { ok: false, error: 'File kosong' };
  if (bytes.length > MAX_SIZE_BYTES) return { ok: false, error: 'Ukuran file maksimal 5 MB' };

  const mimeType = sniffFileType(bytes);
  if (!mimeType) {
    return { ok: false, error: 'Tipe file tidak didukung. Hanya JPG, PNG, WEBP, atau PDF.' };
  }
  return { ok: true, mimeType };
}
