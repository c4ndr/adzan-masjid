import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const MODES = ['fund_summary', 'last_friday_infaq', 'custom'] as const;

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  // Dibuat dengan nilai default PRD kalau belum ada (satu masjid = satu baris).
  const settings = await prisma.tvDisplaySettings.upsert({
    where: { mosqueId },
    create: { mosqueId },
    update: {},
  });

  return NextResponse.json({
    settings: {
      tickerMode: settings.tickerMode,
      tickerCustomText: settings.tickerCustomText,
      showExpenseDetail: settings.showExpenseDetail,
      refreshSeconds: settings.refreshSeconds,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const data: Record<string, unknown> = {};
  if (MODES.includes(body?.tickerMode)) data.tickerMode = body.tickerMode;
  if (typeof body?.tickerCustomText === 'string' || body?.tickerCustomText === null) data.tickerCustomText = body?.tickerCustomText ?? null;
  if (typeof body?.showExpenseDetail === 'boolean') data.showExpenseDetail = body.showExpenseDetail;
  if (Number.isFinite(Number(body?.refreshSeconds))) data.refreshSeconds = Math.max(10, Math.round(Number(body.refreshSeconds)));

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.tvDisplaySettings.upsert({
    where: { mosqueId },
    create: { mosqueId, ...data },
    update: data,
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'display_settings.updated',
    entityType: 'display_settings',
    entityId: updated.id.toString(),
    after: data,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
