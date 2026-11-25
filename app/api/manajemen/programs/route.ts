import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { computeProgramProgress, isValidProgramStatus } from '@/lib/manajemen/programs';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  // Lihat program ikut hak "lihat dashboard & laporan" (sama seperti daftar pos dana) —
  // bagian 3 PRD tidak punya baris "lihat program" terpisah, cuma "kelola program".
  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const includeArchived = req.nextUrl.searchParams.get('includeArchived') === '1';
  const programs = await prisma.program.findMany({
    where: { mosqueId, ...(includeArchived ? {} : { status: { not: 'archived' } }) },
    include: { fund: true },
    orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
  });

  const withProgress = await Promise.all(
    programs.map(async (p) => {
      const { realized, collected } = await computeProgramProgress(p.id);
      return {
        id: p.id.toString(),
        name: p.name,
        description: p.description,
        status: p.status,
        budget: p.budget.toString(),
        fundraisingTarget: p.fundraisingTarget?.toString() ?? null,
        picName: p.picName,
        startDate: p.startDate.toISOString().slice(0, 10),
        targetDate: p.targetDate?.toISOString().slice(0, 10) ?? null,
        fund: { id: p.fund.id.toString(), name: p.fund.name },
        realized: realized.toString(),
        collected: collected.toString(),
      };
    })
  );

  return NextResponse.json({ programs: withProgress });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const budget = BigInt(Number.isFinite(Number(body?.budget)) ? Math.round(Number(body.budget)) : -1);
  const fundId = body?.fundId ? BigInt(body.fundId) : null;
  const startDate = body?.startDate ? new Date(body.startDate) : null;

  if (!mosqueId || !name || !fundId || budget < BigInt(0) || !startDate || Number.isNaN(startDate.getTime())) {
    return NextResponse.json({ error: 'Nama, pos dana, anggaran, dan tanggal mulai wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'managePrograms');
  if ('error' in guard) return guard.error;

  const fund = await prisma.fund.findFirst({ where: { id: fundId, mosqueId } });
  if (!fund) return NextResponse.json({ error: 'Pos dana tidak ditemukan' }, { status: 400 });

  const status = isValidProgramStatus(body?.status) ? body.status : 'planning';
  const fundraisingTarget =
    body?.fundraisingTarget != null && Number.isFinite(Number(body.fundraisingTarget))
      ? BigInt(Math.round(Number(body.fundraisingTarget)))
      : null;
  const targetDate = body?.targetDate ? new Date(body.targetDate) : null;

  const program = await prisma.program.create({
    data: {
      mosqueId,
      name,
      description: typeof body?.description === 'string' ? body.description : null,
      status,
      fundId,
      budget,
      fundraisingTarget,
      picName: typeof body?.picName === 'string' ? body.picName.trim() || null : null,
      startDate,
      targetDate: targetDate && !Number.isNaN(targetDate.getTime()) ? targetDate : null,
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'program.created',
    entityType: 'program',
    entityId: program.id.toString(),
    after: { name, budget: budget.toString(), status },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ program: { id: program.id.toString(), name: program.name, status: program.status } });
}
