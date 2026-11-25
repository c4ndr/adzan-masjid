import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

function serialize(c: { id: bigint; name: string; role: string; sortOrder: number }) {
  return { id: c.id.toString(), name: c.name, role: c.role, sortOrder: c.sortOrder };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const members = await prisma.mosqueCommittee.findMany({
    where: { mosqueId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  return NextResponse.json({ committee: members.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const role = typeof body?.role === 'string' ? body.role.trim() : '';
  if (!mosqueId || !name || !role) {
    return NextResponse.json({ error: 'Nama dan jabatan wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const sortOrder = Number.isFinite(Number(body?.sortOrder))
    ? Math.round(Number(body.sortOrder))
    : await prisma.mosqueCommittee.count({ where: { mosqueId } });

  const member = await prisma.mosqueCommittee.create({ data: { mosqueId, name, role, sortOrder } });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'committee.created',
    entityType: 'mosque_committee',
    entityId: member.id.toString(),
    after: { name, role },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ member: serialize(member) });
}
