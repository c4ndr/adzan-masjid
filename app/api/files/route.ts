import { NextRequest, NextResponse } from 'next/server';
import { readdir, mkdir, writeFile, stat } from 'fs/promises';
import path from 'path';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAnyAction } from '@/lib/manajemen/guard';
import { UPLOADS_DIR, resolveUploadPath, sanitizeEntryName, buildFileUrl } from '@/lib/uploads-fs';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif', '.bmp', '.svg', '.heic', '.heif']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.ogg']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.mkv']);

function fileType(ext: string): 'image' | 'audio' | 'video' | 'other' {
  if (IMAGE_EXT.has(ext)) return 'image';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  return 'other';
}

async function uniqueName(dir: string, desiredName: string): Promise<string> {
  const ext = path.extname(desiredName);
  const stem = desiredName.slice(0, desiredName.length - ext.length);
  let candidate = desiredName;
  let n = 1;
  // Nama asli dipertahankan kalau belum dipakai; kalau sudah ada (upload lain dengan nama sama
  // di folder yang sama), tambahkan "-2", "-3", dst — supaya tidak menimpa file orang lain diam-diam.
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

// Jalan terus ke semua sub-folder & kumpulkan file (BUKAN folder) jadi satu daftar rata dengan
// "name" berupa path relatif pakai "/" (mis. "Foto Acara/banner.jpg") — dipakai konsumen lama
// (FilePicker buat pilih background/suara/slide) yang tidak tahu konsep folder sama sekali,
// supaya tetap bisa menemukan file di dalam folder mana pun tanpa perlu diubah.
async function walkFilesRecursive(dir: string, relPrefix: string): Promise<
  { name: string; url: string; type: 'image' | 'audio' | 'video' | 'other'; size: number; mtimeMs: number }[]
> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const results = await Promise.all(
    entries.map(async (entry) => {
      const entryRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        return walkFilesRecursive(path.join(dir, entry.name), entryRel);
      }
      const s = await stat(path.join(dir, entry.name)).catch(() => null);
      return [
        {
          name: entryRel,
          url: buildFileUrl(relPrefix, entry.name),
          type: fileType(path.extname(entry.name).toLowerCase()),
          size: s?.size ?? 0,
          mtimeMs: s?.mtimeMs ?? 0,
        },
      ];
    })
  );
  return results.flat();
}

export async function GET(req: NextRequest) {
  await mkdir(UPLOADS_DIR, { recursive: true });
  const typeFilter = req.nextUrl.searchParams.get('type');
  const folderParam = req.nextUrl.searchParams.get('folder');

  // folder diisi (termasuk string kosong "" = root) -> listing satu tingkat buat Menu File
  // (ada folder + file). folder tidak dikirim sama sekali -> mode lama: rata & rekursif,
  // dipakai FilePicker di halaman lain yang cuma butuh "semua file bertipe X ada di mana saja".
  if (folderParam === null) {
    const files = await walkFilesRecursive(UPLOADS_DIR, '');
    const filtered = files
      .filter((f) => !typeFilter || f.type === typeFilter)
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .map(({ mtimeMs, ...f }) => f);
    return NextResponse.json({ files: filtered });
  }

  const dir = resolveUploadPath(folderParam);
  if (!dir) return NextResponse.json({ error: 'Folder tidak valid' }, { status: 400 });
  await mkdir(dir, { recursive: true });

  const entries = await readdir(dir, { withFileTypes: true });
  const folders = entries
    .filter((e) => e.isDirectory())
    .map((e) => ({ name: e.name, isDir: true as const, path: folderParam ? `${folderParam}/${e.name}` : e.name }));

  const files = await Promise.all(
    entries
      .filter((e) => !e.isDirectory())
      .map(async (e) => {
        const s = await stat(path.join(dir, e.name)).catch(() => null);
        return {
          name: e.name,
          isDir: false as const,
          url: buildFileUrl(folderParam, e.name),
          type: fileType(path.extname(e.name).toLowerCase()),
          size: s?.size ?? 0,
          mtimeMs: s?.mtimeMs ?? 0,
        };
      })
  );

  const filteredFiles = files
    .filter((f) => !typeFilter || f.type === typeFilter)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map(({ mtimeMs, ...f }) => f);

  folders.sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({ folders, files: filteredFiles });
}

export async function POST(req: NextRequest) {
  // Fase 1 migrasi "satu login" — sebelumnya cek token Firebase (requireSignedIn),
  // sekarang pakai sesi MySQL yang sama dengan /manajemen & /admin.
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // Folder upload ini dipakai buat aset tampilan TV (background/slide/logo/APK dst) — bukan
  // data per-mosque, jadi dicek "salah satu keanggotaan aktif punya hak manageTvDisplay".
  const guard = await requireAnyAction(user, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const formData = await req.formData();
  const folderRaw = formData.get('folder');
  const folder = typeof folderRaw === 'string' ? folderRaw : '';
  const dir = resolveUploadPath(folder);
  if (!dir) return NextResponse.json({ error: 'Folder tidak valid' }, { status: 400 });
  await mkdir(dir, { recursive: true });

  const newFolderName = formData.get('newFolderName');
  if (typeof newFolderName === 'string' && newFolderName.trim()) {
    const safeName = sanitizeEntryName(newFolderName, 'Folder Baru');
    const target = path.resolve(dir, safeName);
    if (!target.startsWith(dir + path.sep)) {
      return NextResponse.json({ error: 'Nama folder tidak valid' }, { status: 400 });
    }
    const exists = await stat(target).then(() => true).catch(() => false);
    if (exists) return NextResponse.json({ error: 'Folder dengan nama itu sudah ada' }, { status: 409 });
    await mkdir(target, { recursive: true });
    return NextResponse.json({ name: safeName, path: folder ? `${folder}/${safeName}` : safeName });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 });
  }

  const safeName = await uniqueName(dir, sanitizeEntryName(file.name, 'file'));
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, safeName), buffer);

  return NextResponse.json({ name: safeName, url: buildFileUrl(folder, safeName) });
}
