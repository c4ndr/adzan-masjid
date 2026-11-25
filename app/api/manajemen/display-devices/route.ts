import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { generateDeviceToken } from '@/lib/manajemen/display';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const ONLINE_WINDOW_MS = 3 * 60 * 1000; // 6.8: online kalau last_seen_at < 3 menit

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const devices = await prisma.displayDevice.findMany({ where: { mosqueId }, orderBy: { createdAt: 'desc' } });
  const now = Date.now();

  return NextResponse.json({
    devices: devices.map((d) => ({
      id: d.id.toString(),
      name: d.name,
      lastSeenAt: d.lastSeenAt,
      online: !d.revokedAt && !!d.lastSeenAt && now - d.lastSeenAt.getTime() < ONLINE_WINDOW_MS,
      revoked: !!d.revokedAt,
    })),
  });
}

// BR-50: tautan pemasangan cuma ditampilkan SEKALI, saat perangkat dibuat — token aslinya
// tidak pernah bisa diambil lagi setelah response ini (cuma hash yang disimpan).
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';

  if (!mosqueId || !name) return NextResponse.json({ error: 'Nama perangkat wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const { token, tokenHash } = generateDeviceToken();
  const device = await prisma.displayDevice.create({ data: { mosqueId, name, tokenHash } });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'display_device.created',
    entityType: 'display_device',
    entityId: device.id.toString(),
    after: { name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    device: { id: device.id.toString(), name: device.name },
    pairUrl: `/display?pair=${token}`,
  });
}
