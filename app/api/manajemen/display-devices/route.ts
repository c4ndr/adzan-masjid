import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { claimPairingCode } from '@/lib/manajemen/display';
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

// Pemasangan TV tanpa ketik token manual (~/.claude/plans/melodic-puzzling-teacup.md) —
// admin ketik/scan kode 6 karakter yang TAMPIL DI TV (bukan mengetik token panjang di TV
// itu sendiri). Token device asli tetap acak 32-byte seperti sebelumnya (BR-50), cuma cara
// nganternya ke TV yang berubah: lewat polling kode pendek, bukan link sekali-tampil.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  // Nama perangkat opsional — default "TV" kalau dikosongkan, supaya pemasangan tidak
  // terhambat cuma gara-gara belum sempat mikirin nama (bisa diganti/dihapus kapan saja).
  const name = (typeof body?.name === 'string' ? body.name.trim() : '') || 'TV';
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';

  if (!mosqueId || !code) {
    return NextResponse.json({ error: 'Kode dari TV wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const result = await claimPairingCode(code, mosqueId, name);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'display_device.created',
    entityType: 'display_device',
    entityId: result.deviceId.toString(),
    after: { name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ device: { id: result.deviceId.toString(), name } });
}
