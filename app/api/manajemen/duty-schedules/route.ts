import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import { utcDateOnly } from '@/lib/manajemen/date-utils';

const TYPES = ['friday_khatib', 'imam', 'muadzin', 'muroqi', 'study'] as const;

function serialize(d: {
  id: bigint; type: string; date: Date; time: string | null; personName: string; title: string | null; notes: string | null;
}) {
  return {
    id: d.id.toString(),
    type: d.type,
    date: d.date.toISOString().slice(0, 10),
    time: d.time,
    personName: d.personName,
    title: d.title,
    notes: d.notes,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const from = req.nextUrl.searchParams.get('from'); // YYYY-MM-DD
  const to = req.nextUrl.searchParams.get('to');
  const where: Record<string, unknown> = { mosqueId };
  if (from && to) {
    const [fy, fm, fd] = from.split('-').map(Number);
    const [ty, tm, td] = to.split('-').map(Number);
    where.date = { gte: utcDateOnly(fy, fm - 1, fd), lte: utcDateOnly(ty, tm - 1, td) };
  }

  const schedules = await prisma.dutySchedule.findMany({
    where,
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });

  return NextResponse.json({ schedules: schedules.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const type = TYPES.includes(body?.type) ? body.type : null;
  const personName = typeof body?.personName === 'string' ? body.personName.trim() : '';
  const date = body?.date ? new Date(body.date) : null;

  if (!mosqueId || !type || !personName || !date || Number.isNaN(date.getTime())) {
    return NextResponse.json({ error: 'Jenis petugas, nama, dan tanggal wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageDutySchedules');
  if ('error' in guard) return guard.error;

  const schedule = await prisma.dutySchedule.create({
    data: {
      mosqueId,
      type,
      date,
      time: typeof body?.time === 'string' ? body.time.trim() || null : null,
      personName,
      title: typeof body?.title === 'string' ? body.title.trim() || null : null,
      notes: typeof body?.notes === 'string' ? body.notes : null,
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'duty_schedule.created',
    entityType: 'duty_schedule',
    entityId: schedule.id.toString(),
    after: { type, personName, date: schedule.date.toISOString().slice(0, 10) },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ schedule: serialize(schedule) });
}
