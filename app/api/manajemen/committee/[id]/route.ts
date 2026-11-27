import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const existing = await prisma.mosqueCommittee.findUnique({ where: { id: BigInt(id) } });
  if (!existing) return NextResponse.json({ error: 'Pengurus tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body?.role === 'string' && body.role.trim()) data.role = body.role.trim();
  if (Number.isFinite(Number(body?.sortOrder))) data.sortOrder = Math.round(Number(body.sortOrder));
  if (Number.isFinite(Number(body?.level))) data.level = Math.max(0, Math.round(Number(body.level)));

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  await prisma.mosqueCommittee.update({ where: { id: existing.id }, data });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'committee.updated',
    entityType: 'mosque_committee',
    entityId: existing.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const existing = await prisma.mosqueCommittee.findUnique({ where: { id: BigInt(id) } });
  if (!existing) return NextResponse.json({ error: 'Pengurus tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.mosqueCommittee.delete({ where: { id: existing.id } });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'committee.deleted',
    entityType: 'mosque_committee',
    entityId: existing.id.toString(),
    before: { name: existing.name, role: existing.role },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
