import { NextRequest, NextResponse } from 'next/server';
import { readdir, mkdir, writeFile, stat } from 'fs/promises';
import path from 'path';
import { requireSignedIn } from '@/lib/api-auth';

const UPLOADS_DIR = '/home/candra/adzan-masjid-uploads';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.ogg']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.mkv']);

function fileType(ext: string): 'image' | 'audio' | 'video' | 'other' {
  if (IMAGE_EXT.has(ext)) return 'image';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  return 'other';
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
        url: `/api/files/${name}`,
        type: fileType(path.extname(name).toLowerCase()),
        size: s?.size ?? 0,
      };
    })
  );
  const filtered = files.filter((f) => !typeFilter || f.type === typeFilter).sort((a, b) => b.name.localeCompare(a.name));
  return NextResponse.json({ files: filtered });
}

export async function POST(req: NextRequest) {
  if (!(await requireSignedIn(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 });
  }

  const ext = path.extname(file.name).toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  await mkdir(UPLOADS_DIR, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOADS_DIR, safeName), buffer);

  return NextResponse.json({ name: safeName, url: `/api/files/${safeName}` });
}
