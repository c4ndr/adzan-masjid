import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const device = await prisma.displayDevice.findUnique({ where: { id: BigInt(id) } });
  if (!device) return NextResponse.json({ error: 'Perangkat tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, device.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.displayDevice.update({ where: { id: device.id }, data: { revokedAt: new Date() } });

  await writeAuditLog({
    mosqueId: device.mosqueId,
    userId: user.id,
    action: 'display_device.revoked',
    entityType: 'display_device',
    entityId: device.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
