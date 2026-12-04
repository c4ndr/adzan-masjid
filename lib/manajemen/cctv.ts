import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

// RTSP URL kamera CCTV berisi user/password DVR — tidak boleh tersimpan polos di database
// (beda dari media TV biasa yang memang publik). Pakai AES-256-GCM, kunci dari env var
// CCTV_CREDENTIALS_KEY (64 karakter hex = 32 byte), pola sama seperti SESSION_SECRET: sekali
// digenerate, taruh di .env, jangan pernah diganti setelah ada kamera tersimpan (ganti kunci =
// semua rtspUrlEncrypted yang sudah ada jadi tidak bisa didekrip lagi).
function getKey(): Buffer {
  const hex = process.env.CCTV_CREDENTIALS_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error('CCTV_CREDENTIALS_KEY belum diset di .env (wajib 64 karakter hex / 32 byte)');
  }
  return Buffer.from(hex, 'hex');
}

export function encryptRtspUrl(rtspUrl: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(rtspUrl, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString('base64');
}

export function decryptRtspUrl(encrypted: string): string {
  const raw = Buffer.from(encrypted, 'base64');
  const iv = raw.subarray(0, 12);
  const authTag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

// Nama path di mediamtx (lihat INSTALL/plan CCTV) — hanya huruf/angka/strip, karena dipakai
// langsung sebagai segmen URL (/api/display/cctv/<streamKey>/...) dan sebagai nama path
// mediamtx itu sendiri.
export function slugifyStreamKey(name: string): string {
  const base = name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `cam-${randomBytes(3).toString('hex')}`;
}

const MEDIAMTX_API_URL = process.env.MEDIAMTX_API_URL ?? 'http://127.0.0.1:9997';
export const MEDIAMTX_HLS_URL = process.env.MEDIAMTX_HLS_URL ?? 'http://127.0.0.1:8888';

type MediamtxResult = { ok: true } | { ok: false; error: string };

// Mediamtx dikonfigurasi dengan "paths: {}" kosong (lihat mediamtx.yml) — tiap kamera
// didaftarkan/dihapus lewat API kontrolnya saat admin CRUD, bukan edit YAML manual.
// SENGAJA tidak melempar error kalau mediamtx belum terpasang/jalan (BR CCTV: admin tetap
// boleh menyimpan data kamera lebih dulu sebelum Fase 0/1 jaringan+relay selesai) — caller
// cukup tampilkan peringatan non-fatal, baris DB tetap tersimpan.
async function callMediamtxApi(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<MediamtxResult> {
  try {
    const res = await fetch(`${MEDIAMTX_API_URL}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok && res.status !== 404) {
      return { ok: false, error: `mediamtx API ${method} ${path} -> HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `mediamtx tidak bisa dihubungi (${err instanceof Error ? err.message : 'unknown error'})` };
  }
}

export function registerMediamtxPath(streamKey: string, rtspUrl: string): Promise<MediamtxResult> {
  return callMediamtxApi('POST', `/v3/config/paths/add/${streamKey}`, {
    source: rtspUrl,
    sourceOnDemand: true,
  });
}

export function updateMediamtxPath(streamKey: string, rtspUrl: string): Promise<MediamtxResult> {
  return callMediamtxApi('PATCH', `/v3/config/paths/patch/${streamKey}`, {
    source: rtspUrl,
    sourceOnDemand: true,
  });
}

export function removeMediamtxPath(streamKey: string): Promise<MediamtxResult> {
  return callMediamtxApi('DELETE', `/v3/config/paths/delete/${streamKey}`);
}

const HLS_CONTENT_TYPES: Record<string, string> = {
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.m4s': 'video/iso.segment',
  '.mp4': 'video/mp4',
};

// Dipakai kedua proxy route (admin monitoring & TV) — mediamtx jadi satu-satunya tempat yang
// tahu RTSP URL asli, browser/TV cuma pernah lihat segmen HLS lewat Next.js ini. Playlist
// (.m3u8) SENGAJA tidak di-cache (live, berubah tiap beberapa detik); segmen boleh cache
// pendek karena immutable begitu ditulis.
// `search` (query string asli, termasuk tanda "?") WAJIB diteruskan apa adanya — mediamtx
// menaruh "?session=<uuid>" di URL playlist/segmen turunannya sendiri (bukan cuma cookie),
// dan menolak dengan 401 "session not found" kalau query itu dibuang di tengah jalan.
export async function proxyHlsSegment(streamKey: string, segments: string[], search = ''): Promise<Response> {
  const suffix = segments.map((s) => encodeURIComponent(s)).join('/');
  const upstream = await fetch(`${MEDIAMTX_HLS_URL}/${streamKey}/${suffix}${search}`, { signal: AbortSignal.timeout(10000) }).catch(
    () => null
  );
  if (!upstream || !upstream.ok) {
    return new Response('Stream tidak tersedia', { status: 502 });
  }

  const ext = `.${segments[segments.length - 1]?.split('.').pop() ?? ''}`;
  const contentType = HLS_CONTENT_TYPES[ext] ?? upstream.headers.get('content-type') ?? 'application/octet-stream';
  const isPlaylist = ext === '.m3u8';

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': isPlaylist ? 'no-store' : 'public, max-age=30',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
