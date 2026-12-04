import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { proxyHlsSegment } from '@/lib/manajemen/cctv';

// Proxy HLS buat halaman monitoring admin (/manajemen/cctv) — auth pakai sesi login biasa,
// bukan device token (beda dari route TV di app/api/display/cctv).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; path: string[] }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  const { id, path } = await params;
  const camera = await prisma.cctvCamera.findUnique({ where: { id: BigInt(id) } });
  if (!camera) return new Response('Kamera tidak ditemukan', { status: 404 });

  const guard = await requireAction(user, camera.mosqueId, 'manageCctv');
  if ('error' in guard) return new Response('Peran Anda tidak punya akses ini', { status: 403 });

  return proxyHlsSegment(camera.streamKey, path, req.nextUrl.search);
}
