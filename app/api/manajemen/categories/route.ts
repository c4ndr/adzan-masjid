import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const direction = req.nextUrl.searchParams.get('direction');
  const includeInactive = req.nextUrl.searchParams.get('includeInactive') === '1';
  const categories = await prisma.category.findMany({
    where: {
      mosqueId,
      ...(direction === 'in' || direction === 'out' ? { direction } : {}),
      ...(includeInactive ? {} : { isActive: true }),
      // Kategori sistem (Transfer antar pos, Koreksi) dipakai OTOMATIS oleh sistem —
      // tidak ditawarkan di form pilih kategori manual.
      isSystem: false,
    },
    orderBy: { name: 'asc' },
  });

  return NextResponse.json({
    categories: categories.map((c) => ({
      id: c.id.toString(),
      direction: c.direction,
      name: c.name,
      isActive: c.isActive,
    })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const direction = body?.direction === 'in' || body?.direction === 'out' ? body.direction : null;

  if (!mosqueId || !name || !direction) {
    return NextResponse.json({ error: 'Nama dan arah kategori wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageFundsCategories');
  if ('error' in guard) return guard.error;

  const category = await prisma.category.create({ data: { mosqueId, name, direction } });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'category.created',
    entityType: 'category',
    entityId: category.id.toString(),
    after: { name, direction },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ category: { id: category.id.toString(), name: category.name, direction: category.direction, isActive: true } });
}
