import { NextRequest, NextResponse } from 'next/server';
import { readdir, mkdir, writeFile, stat } from 'fs/promises';
import path from 'path';
import { getCurrentUser } from '@/lib/manajemen/session';

const UPLOADS_DIR = '/home/candra/adzan-masjid-uploads';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif', '.bmp', '.svg', '.heic', '.heif']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.ogg']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.mkv']);

function fileType(ext: string): 'image' | 'audio' | 'video' | 'other' {
  if (IMAGE_EXT.has(ext)) return 'image';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  return 'other';
}

// Karakter di luar daftar ini (termasuk "/" dan "..") diganti "_" supaya nama file tidak bisa
// keluar dari UPLOADS_DIR dan tetap aman dipakai di URL/filesystem, tapi tetap terbaca manusia.
function sanitizeFileName(originalName: string): string {
  const base = path.basename(originalName).normalize('NFC');
  const cleaned = base.replace(/[^a-zA-Z0-9 ._-]/g, '_').replace(/^\.+/, '').trim();
  return cleaned || 'file';
}

async function uniqueFileName(dir: string, desiredName: string): Promise<string> {
  const ext = path.extname(desiredName);
  const stem = desiredName.slice(0, desiredName.length - ext.length);
  let candidate = desiredName;
  let n = 1;
  // Nama asli dipertahankan kalau belum dipakai; kalau sudah ada (upload lain dengan nama sama),
  // tambahkan "-2", "-3", dst — supaya tidak menimpa file orang lain secara diam-diam.
  while (
    await stat(path.join(dir, candidate))
      .then(() => true)
      .catch(() => false)
  ) {
    n += 1;
    candidate = `${stem}-${n}${ext}`;
  }
  return candidate;
}

export async function GET(req: NextRequest) {
  await mkdir(UPLOADS_DIR, { recursive: true });
  const typeFilter = req.nextUrl.searchParams.get('type');
  const names = await readdir(UPLOADS_DIR);
  const files = await Promise.all(
    names.map(async (name) => {
      const s = await stat(path.join(UPLOADS_DIR, name)).catch(() => null);
      return {
        name,
        url: `/api/files/${encodeURIComponent(name)}`,
        type: fileType(path.extname(name).toLowerCase()),
        size: s?.size ?? 0,
        mtimeMs: s?.mtimeMs ?? 0,
      };
    })
  );
  const filtered = files
    .filter((f) => !typeFilter || f.type === typeFilter)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map(({ mtimeMs, ...f }) => f);
  return NextResponse.json({ files: filtered });
}

export async function POST(req: NextRequest) {
  // Fase 1 migrasi "satu login" — sebelumnya cek token Firebase (requireSignedIn),
  // sekarang pakai sesi MySQL yang sama dengan /manajemen & /admin.
  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 });
  }

  await mkdir(UPLOADS_DIR, { recursive: true });
  const safeName = await uniqueFileName(UPLOADS_DIR, sanitizeFileName(file.name));
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOADS_DIR, safeName), buffer);

  return NextResponse.json({ name: safeName, url: `/api/files/${encodeURIComponent(safeName)}` });
}
