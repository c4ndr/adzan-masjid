import { NextRequest, NextResponse } from 'next/server';
import { readFile, unlink, rm, stat } from 'fs/promises';
import { createReadStream, ReadStream } from 'fs';
import path from 'path';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAnyAction } from '@/lib/manajemen/guard';
import { UPLOADS_DIR } from '@/lib/uploads-fs';

// Readable.toWeb() lempar ERR_INVALID_STATE (uncaught) kalau klien cancel request
// di tengah stream (misal video/audio di /display ganti-ganti) — controller ditutup
// dua kali. Bungkus manual supaya tiap operasi controller aman dari race itu.
function nodeStreamToWeb(nodeStream: ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk) => {
        try {
          controller.enqueue(chunk as Uint8Array);
        } catch {}
      });
      nodeStream.on('end', () => {
        try {
          controller.close();
        } catch {}
      });
      nodeStream.on('error', (err) => {
        try {
          controller.error(err);
        } catch {}
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.apk': 'application/vnd.android.package-archive',
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const resolved = path.resolve(UPLOADS_DIR, path.join(...segments));

  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? 'application/octet-stream';
  // Dorong browser TV buat download (bukan coba render inline) untuk file non-media seperti APK —
  // beberapa browser TV yang terbatas bisa nolak/bilang "file tidak didukung" tanpa header ini.
  const downloadHeaders: Record<string, string> =
    ext === '.apk' ? { 'Content-Disposition': `attachment; filename="${path.basename(resolved)}"` } : {};

  // Video tidak boleh di-cache CDN: kalau CDN simpan versi penuh (200), permintaan Range berikutnya
  // (dibutuhkan browser buat streaming/seek) akan diabaikan dan selalu dikirim utuh — bikin macet/buffer lama.
  const isVideo = contentType.startsWith('video/');
  const cacheControl = isVideo ? 'no-store' : 'public, max-age=86400';

  let stats;
  try {
    stats = await stat(resolved);
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const range = req.headers.get('range');
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match?.[1] ? parseInt(match[1], 10) : 0;
    const end = match?.[2] ? parseInt(match[2], 10) : stats.size - 1;
    const stream = nodeStreamToWeb(createReadStream(resolved, { start, end }));

    return new NextResponse(stream, {
      status: 206,
      headers: {
        'Content-Range': `bytes ${start}-${end}/${stats.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        ...downloadHeaders,
      },
    });
  }

  try {
    const data = await readFile(resolved);
    return new NextResponse(data, {
      headers: {
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(stats.size),
        'Cache-Control': cacheControl,
        ...downloadHeaders,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  // Fase 1 migrasi "satu login" — sebelumnya cek token Firebase (requireSignedIn),
  // sekarang pakai sesi MySQL yang sama dengan /manajemen & /admin.
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const guard = await requireAnyAction(user, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const { path: segments } = await params;
  const resolved = path.resolve(UPLOADS_DIR, path.join(...segments));

  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    const stats = await stat(resolved);
    if (stats.isDirectory()) {
      // Hapus folder berikut seluruh isinya — konfirmasi "yakin + apa isinya" sudah ditanya
      // di sisi UI (app/manajemen/files) sebelum request ini dikirim.
      await rm(resolved, { recursive: true, force: true });
    } else {
      await unlink(resolved);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
