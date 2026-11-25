import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

function serialize(k: {
  id: bigint; name: string; teacher: string | null; dayOfWeek: number; time: string; place: string | null; isActive: boolean;
}) {
  return {
    id: k.id.toString(),
    name: k.name,
    teacher: k.teacher,
    dayOfWeek: k.dayOfWeek,
    time: k.time,
    place: k.place,
    isActive: k.isActive,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const classes = await prisma.weeklyClass.findMany({
    where: { mosqueId },
    orderBy: [{ dayOfWeek: 'asc' }, { id: 'asc' }],
  });
  return NextResponse.json({ classes: classes.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const time = typeof body?.time === 'string' ? body.time.trim() : '';
  const dayOfWeek = Number(body?.dayOfWeek);

  if (!mosqueId || !name || !time || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    return NextResponse.json({ error: 'Nama, hari, dan waktu kajian wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const weeklyClass = await prisma.weeklyClass.create({
    data: {
      mosqueId,
      name,
      teacher: typeof body?.teacher === 'string' ? body.teacher.trim() || null : null,
      dayOfWeek,
      time,
      place: typeof body?.place === 'string' ? body.place.trim() || null : null,
      sortOrder: await prisma.weeklyClass.count({ where: { mosqueId } }),
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'weekly_class.created',
    entityType: 'weekly_class',
    entityId: weeklyClass.id.toString(),
    after: { name, dayOfWeek },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ class: serialize(weeklyClass) });
}
