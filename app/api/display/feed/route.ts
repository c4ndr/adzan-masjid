import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyDeviceToken, isFeedRateLimited, buildDisplayFeed } from '@/lib/manajemen/display';

// BR-50: TV cuma boleh ambil data lewat endpoint ini, dengan token perangkat.
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : '';
  if (!token) return NextResponse.json({ error: 'Token tidak ada' }, { status: 401 });

  const device = await verifyDeviceToken(token);
  if (!device) return NextResponse.json({ error: 'Token tidak valid atau sudah dicabut' }, { status: 401 });

  if (device.mosque.status === 'suspended') {
    return NextResponse.json({ error: 'Masjid ini dinonaktifkan' }, { status: 403 });
  }

  if (isFeedRateLimited(device.id)) {
    return NextResponse.json({ error: 'Terlalu banyak permintaan, coba lagi sebentar' }, { status: 429 });
  }

  await prisma.displayDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });

  const feed = await buildDisplayFeed(device.mosqueId);
  if (!feed) return NextResponse.json({ error: 'Masjid tidak ditemukan' }, { status: 404 });

  return NextResponse.json(feed);
}
