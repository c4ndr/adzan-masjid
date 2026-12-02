import { describe, it, expect, vi } from 'vitest';
import { validateAttachmentFile, sniffFileType } from '@/lib/manajemen/file-validation';
import { signAttachmentAccess, verifyAttachmentAccess } from '@/lib/manajemen/signed-url';
import { saveDisplayMedia, resolveExistingMedia } from '@/lib/manajemen/display';

describe('Upload bukti transaksi: validasi dari ISI file, bukan nama/ekstensi', () => {
  it('file .php yang pura-pura .jpg (byte-nya bukan gambar) ditolak', () => {
    // Ini persis skenario yang PRD minta: nama boleh apa saja, yang diperiksa isinya.
    const phpBytes = new TextEncoder().encode('<?php system($_GET["c"]); ?>'.padEnd(20, ' '));
    const result = validateAttachmentFile(phpBytes);
    expect(result.ok).toBe(false);
  });

  it('JPEG asli (magic bytes FF D8 FF) diterima', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffFileType(jpeg)).toBe('image/jpeg');
    expect(validateAttachmentFile(jpeg).ok).toBe(true);
  });

  it('PNG asli diterima', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(sniffFileType(png)).toBe('image/png');
  });

  it('PDF asli diterima', () => {
    const pdf = new TextEncoder().encode('%PDF-1.4 isi dummy pdf');
    expect(sniffFileType(pdf)).toBe('application/pdf');
  });

  it('file lebih dari 5 MB ditolak', () => {
    const big = new Uint8Array(6 * 1024 * 1024);
    big.set([0xff, 0xd8, 0xff]); // header JPEG valid, cuma ukurannya kelewatan
    const result = validateAttachmentFile(big);
    expect(result.ok).toBe(false);
  });
});

describe('BR 8.8: media slide Tampilan TV dibatasi ukuran (20 MB gambar / 200 MB video)', () => {
  // Cuma uji jalur TOLAK (tidak pernah sampai nulis file ke disk) — jalur terima butuh
  // tulis file sungguhan ke /home/candra/adzan-masjid-uploads, di luar lingkup unit test.
  it('tipe file tidak didukung ditolak', async () => {
    const file = new File([new Uint8Array(10)], 'virus.exe', { type: 'application/octet-stream' });
    const result = await saveDisplayMedia(file);
    expect('error' in result).toBe(true);
  });

  it('gambar lebih dari 20 MB ditolak', async () => {
    const file = new File([new Uint8Array(1)], 'besar.jpg');
    Object.defineProperty(file, 'size', { value: 21 * 1024 * 1024 });
    const result = await saveDisplayMedia(file);
    expect(result).toEqual({ error: 'Ukuran file maksimal 20 MB' });
  });

  it('video lebih dari 200 MB ditolak', async () => {
    const file = new File([new Uint8Array(1)], 'besar.mp4');
    Object.defineProperty(file, 'size', { value: 201 * 1024 * 1024 });
    const result = await saveDisplayMedia(file);
    expect(result).toEqual({ error: 'Ukuran file maksimal 200 MB' });
  });

  // Regresi 2 Des 2026: file ".jfif" (umum dari screenshot/kamera) lolos galeri FilePicker
  // (app/api/files pakai daftar ekstensi lebih luas) tapi ditolak lagi di sini begitu dipilih
  // jadi slide -- daftar ekstensi di dua tempat itu sempat tidak sinkron. Error "tidak
  // ditemukan" (bukan "tipe tidak didukung") di bawah membuktikan validasi TIPE-nya sudah
  // lolos; file-nya sendiri sengaja tidak dibuat sungguhan (tidak boleh nulis ke folder
  // upload produksi dari unit test).
  it('ekstensi .jfif/.heic/.avif/.bmp tidak lagi ditolak sebagai "tipe tidak didukung"', async () => {
    for (const name of ['foto.jfif', 'foto.heic', 'foto.avif', 'foto.bmp']) {
      const result = await resolveExistingMedia(`tidak-ada-${name}`);
      expect(result).toEqual({ error: 'File tidak ditemukan di folder upload.' });
    }
  });
});

describe('BR 8.9: bukti transaksi cuma lewat URL bertanda tangan, kedaluwarsa 10 menit', () => {
  it('tanpa token (tanpa login) ditolak', () => {
    expect(verifyAttachmentAccess('')).toBeNull();
    expect(verifyAttachmentAccess('token-ngawur-123')).toBeNull();
  });

  it('token valid yang baru dibuat bisa diverifikasi & cocok id-nya', () => {
    const token = signAttachmentAccess(BigInt(42));
    expect(verifyAttachmentAccess(token)).toBe(BigInt(42));
  });

  it('token yang di-tamper (payload diubah) ditolak', () => {
    const token = signAttachmentAccess(BigInt(42));
    const [, expires, sig] = token.split('.');
    const tampered = `43.${expires}.${sig}`; // ganti id tapi signature tetap yang lama
    expect(verifyAttachmentAccess(tampered)).toBeNull();
  });

  it('token yang sudah lewat 10 menit ditolak', () => {
    vi.useFakeTimers();
    const token = signAttachmentAccess(BigInt(42));
    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(verifyAttachmentAccess(token)).toBeNull();
    vi.useRealTimers();
  });
});
