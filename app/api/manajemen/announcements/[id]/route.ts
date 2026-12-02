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
  const existing = await prisma.announcement.findUnique({ where: { id: BigInt(id) } });
  if (!existing) return NextResponse.json({ error: 'Pengumuman tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.text === 'string' && body.text.trim()) data.text = body.text.trim();
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;
  if (typeof body?.isImportant === 'boolean') data.isImportant = body.isImportant;
  if (Number.isFinite(Number(body?.sortOrder))) data.sortOrder = Math.round(Number(body.sortOrder));

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  await prisma.announcement.update({ where: { id: existing.id }, data });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'announcement.updated',
    entityType: 'announcement',
    entityId: existing.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const existing = await prisma.announcement.findUnique({ where: { id: BigInt(id) } });
  if (!existing) return NextResponse.json({ error: 'Pengumuman tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.announcement.delete({ where: { id: existing.id } });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'announcement.deleted',
    entityType: 'announcement',
    entityId: existing.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
