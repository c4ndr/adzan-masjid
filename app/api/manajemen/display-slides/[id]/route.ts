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
  const slide = await prisma.displaySlide.findUnique({ where: { id: BigInt(id) } });
  if (!slide) return NextResponse.json({ error: 'Slide tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, slide.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;
  if (Number.isFinite(Number(body?.sortOrder))) data.sortOrder = Math.round(Number(body.sortOrder));
  if (Number.isFinite(Number(body?.durationSeconds))) data.durationSeconds = Math.max(1, Math.round(Number(body.durationSeconds)));
  if (typeof body?.announcementText === 'string' || body?.announcementText === null) data.announcementText = body?.announcementText ?? null;
  if (typeof body?.label === 'string' || body?.label === null) data.label = body?.label?.trim?.() || null;
  if (typeof body?.scheduleEnabled === 'boolean') data.scheduleEnabled = body.scheduleEnabled;
  if (typeof body?.startTime === 'string' || body?.startTime === null) data.startTime = body?.startTime || null;
  if (typeof body?.endTime === 'string' || body?.endTime === null) data.endTime = body?.endTime || null;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  await prisma.displaySlide.update({ where: { id: slide.id }, data });

  await writeAuditLog({
    mosqueId: slide.mosqueId,
    userId: user.id,
    action: 'display_slide.updated',
    entityType: 'display_slide',
    entityId: slide.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const slide = await prisma.displaySlide.findUnique({ where: { id: BigInt(id) } });
  if (!slide) return NextResponse.json({ error: 'Slide tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, slide.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.displaySlide.delete({ where: { id: slide.id } });

  await writeAuditLog({
    mosqueId: slide.mosqueId,
    userId: user.id,
    action: 'display_slide.deleted',
    entityType: 'display_slide',
    entityId: slide.id.toString(),
    before: { type: slide.type },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
