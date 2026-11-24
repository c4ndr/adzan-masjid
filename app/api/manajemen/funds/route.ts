import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { computeFundBalance } from '@/lib/manajemen/finance';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const includeInactive = req.nextUrl.searchParams.get('includeInactive') === '1';
  const funds = await prisma.fund.findMany({
    where: { mosqueId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: { sortOrder: 'asc' },
  });

  const withBalance = await Promise.all(
    funds.map(async (f) => ({
      id: f.id.toString(),
      name: f.name,
      type: f.type,
      description: f.description,
      isActive: f.isActive,
      sortOrder: f.sortOrder,
      balance: (await computeFundBalance(f.id)).toString(),
    }))
  );

  return NextResponse.json({ funds: withBalance });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const type = body?.type === 'restricted' ? 'restricted' : body?.type === 'operational' ? 'operational' : null;

  if (!mosqueId || !name || !type) {
    return NextResponse.json({ error: 'Nama dan jenis pos dana wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageFundsCategories');
  if ('error' in guard) return guard.error;

  const fund = await prisma.fund.create({
    data: {
      mosqueId,
      name,
      type,
      description: typeof body?.description === 'string' ? body.description : null,
      sortOrder: await prisma.fund.count({ where: { mosqueId } }),
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'fund.created',
    entityType: 'fund',
    entityId: fund.id.toString(),
    after: { name, type },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ fund: { id: fund.id.toString(), name: fund.name, type: fund.type, isActive: true, balance: '0' } });
}
