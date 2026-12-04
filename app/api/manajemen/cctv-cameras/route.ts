import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import { encryptRtspUrl, slugifyStreamKey, registerMediamtxPath } from '@/lib/manajemen/cctv';
import type { CctvCamera } from '@prisma/client';

function serialize(c: Omit<CctvCamera, 'rtspUrlEncrypted'>) {
  return {
    id: c.id.toString(),
    name: c.name,
    streamKey: c.streamKey,
    isActive: c.isActive,
    includeInSlideRotation: c.includeInSlideRotation,
    durationSeconds: c.durationSeconds,
    sortOrder: c.sortOrder,
  };
}

async function uniqueStreamKey(mosqueId: bigint, desired: string): Promise<string> {
  let candidate = desired;
  let n = 1;
  // Stream key unik secara global (dipakai langsung sebagai nama path mediamtx), bukan cuma
  // per-mosque — jadi cek ke semua baris, bukan cuma punya mosque ini.
  while (await prisma.cctvCamera.findUnique({ where: { streamKey: candidate } })) {
    n += 1;
    candidate = `${desired}-${n}`;
  }
  return candidate;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageCctv');
  if ('error' in guard) return guard.error;

  const cameras = await prisma.cctvCamera.findMany({ where: { mosqueId }, orderBy: { sortOrder: 'asc' } });
  return NextResponse.json({ cameras: cameras.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const rtspUrl = typeof body?.rtspUrl === 'string' ? body.rtspUrl.trim() : '';

  if (!mosqueId || !name || !rtspUrl) {
    return NextResponse.json({ error: 'mosqueId, nama, dan RTSP URL wajib diisi' }, { status: 400 });
  }
  if (!/^rtsp:\/\//i.test(rtspUrl)) {
    return NextResponse.json({ error: 'RTSP URL harus diawali rtsp://' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageCctv');
  if ('error' in guard) return guard.error;

  const streamKey = await uniqueStreamKey(mosqueId, slugifyStreamKey(name));
  const sortOrder = await prisma.cctvCamera.count({ where: { mosqueId } });

  const camera = await prisma.cctvCamera.create({
    data: {
      mosqueId,
      name,
      streamKey,
      rtspUrlEncrypted: encryptRtspUrl(rtspUrl),
      sortOrder,
    },
  });

  const relay = await registerMediamtxPath(streamKey, rtspUrl);

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'cctv_camera.created',
    entityType: 'cctv_camera',
    entityId: camera.id.toString(),
    after: { name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    camera: serialize(camera),
    // Kalau mediamtx belum terpasang/jalan (Fase 0/1 jaringan+relay belum beres), baris
    // kamera tetap tersimpan — admin cukup diberi tahu stream belum bisa jalan dulu.
    relayWarning: relay.ok ? null : relay.error,
  });
}
