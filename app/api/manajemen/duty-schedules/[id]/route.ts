import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const TYPES = ['friday_khatib', 'imam', 'muadzin', 'muroqi', 'study'] as const;

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const schedule = await prisma.dutySchedule.findUnique({ where: { id: BigInt(id) } });
  if (!schedule) return NextResponse.json({ error: 'Jadwal tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, schedule.mosqueId, 'manageDutySchedules');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};

  if (TYPES.includes(body?.type)) data.type = body.type;
  if (body?.date) {
    const d = new Date(body.date);
    if (!Number.isNaN(d.getTime())) data.date = d;
  }
  if (typeof body?.time === 'string' || body?.time === null) data.time = body?.time?.trim?.() || null;
  if (typeof body?.personName === 'string' && body.personName.trim()) data.personName = body.personName.trim();
  if (typeof body?.title === 'string' || body?.title === null) data.title = body?.title?.trim?.() || null;
  if (typeof body?.notes === 'string' || body?.notes === null) data.notes = body?.notes ?? null;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.dutySchedule.update({ where: { id: schedule.id }, data });

  await writeAuditLog({
    mosqueId: schedule.mosqueId,
    userId: user.id,
    action: 'duty_schedule.updated',
    entityType: 'duty_schedule',
    entityId: schedule.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ schedule: { id: updated.id.toString() } });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const schedule = await prisma.dutySchedule.findUnique({ where: { id: BigInt(id) } });
  if (!schedule) return NextResponse.json({ error: 'Jadwal tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, schedule.mosqueId, 'manageDutySchedules');
  if ('error' in guard) return guard.error;

  await prisma.dutySchedule.delete({ where: { id: schedule.id } });

  await writeAuditLog({
    mosqueId: schedule.mosqueId,
    userId: user.id,
    action: 'duty_schedule.deleted',
    entityType: 'duty_schedule',
    entityId: schedule.id.toString(),
    before: { type: schedule.type, personName: schedule.personName },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
