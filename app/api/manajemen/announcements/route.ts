import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

function serialize(a: { id: bigint; text: string; isActive: boolean; isImportant: boolean; sortOrder: number }) {
  return { id: a.id.toString(), text: a.text, isActive: a.isActive, isImportant: a.isImportant, sortOrder: a.sortOrder };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const announcements = await prisma.announcement.findMany({
    where: { mosqueId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  return NextResponse.json({ announcements: announcements.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!mosqueId || !text) return NextResponse.json({ error: 'Teks pengumuman wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const announcement = await prisma.announcement.create({
    data: {
      mosqueId,
      text,
      isImportant: body?.isImportant === true,
      sortOrder: await prisma.announcement.count({ where: { mosqueId } }),
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'announcement.created',
    entityType: 'announcement',
    entityId: announcement.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ announcement: serialize(announcement) });
}
