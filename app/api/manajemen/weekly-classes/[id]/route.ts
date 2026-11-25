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
  const existing = await prisma.weeklyClass.findUnique({ where: { id: BigInt(id) } });
  if (!existing) return NextResponse.json({ error: 'Jadwal kajian tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body?.teacher === 'string' || body?.teacher === null) data.teacher = body?.teacher?.trim?.() || null;
  if (typeof body?.time === 'string' && body.time.trim()) data.time = body.time.trim();
  if (typeof body?.place === 'string' || body?.place === null) data.place = body?.place?.trim?.() || null;
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;
  const dayOfWeek = Number(body?.dayOfWeek);
  if (Number.isInteger(dayOfWeek) && dayOfWeek >= 0 && dayOfWeek <= 6) data.dayOfWeek = dayOfWeek;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  await prisma.weeklyClass.update({ where: { id: existing.id }, data });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'weekly_class.updated',
    entityType: 'weekly_class',
    entityId: existing.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const existing = await prisma.weeklyClass.findUnique({ where: { id: BigInt(id) } });
  if (!existing) return NextResponse.json({ error: 'Jadwal kajian tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.weeklyClass.delete({ where: { id: existing.id } });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'weekly_class.deleted',
    entityType: 'weekly_class',
    entityId: existing.id.toString(),
    before: { name: existing.name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
