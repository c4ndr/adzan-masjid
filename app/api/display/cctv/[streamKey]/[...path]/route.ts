import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyDeviceToken } from '@/lib/manajemen/display';
import { proxyHlsSegment } from '@/lib/manajemen/cctv';

// BR-50 (sama seperti /api/display/feed): TV cuma boleh ambil stream lewat endpoint ini
// dengan token perangkat — hls.js melampirkan header ini ke tiap request playlist/segmen
// lewat xhrSetup (lihat components/display/cctv-slide.tsx). Kamera juga wajib milik masjid
// yang sama dengan device DAN sedang diizinkan tampil di slide — tanpa ini, device token
// masjid A bisa menebak streamKey masjid lain (slug nama kamera, bukan rahasia).
export async function GET(req: NextRequest, { params }: { params: Promise<{ streamKey: string; path: string[] }> }) {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : '';
  if (!token) return new Response('Token tidak ada', { status: 401 });

  const device = await verifyDeviceToken(token);
  if (!device) return new Response('Token tidak valid atau sudah dicabut', { status: 401 });
  if (device.mosque.status === 'suspended') return new Response('Masjid ini dinonaktifkan', { status: 403 });

  const { streamKey, path } = await params;
  const camera = await prisma.cctvCamera.findUnique({ where: { streamKey } });
  if (!camera || camera.mosqueId !== device.mosqueId || !camera.isActive || !camera.includeInSlideRotation) {
    return new Response('Kamera tidak ditemukan', { status: 404 });
  }

  return proxyHlsSegment(streamKey, path, req.nextUrl.search);
}
