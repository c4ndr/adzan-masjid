import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const STRING_FIELDS = [
  'backgroundType',
  'backgroundColor',
  'clockStyle',
  'accentColor',
  'themeId',
  'layoutStyle',
  'qrisLabel',
  'silentNoticeTitle',
  'silentNoticeMessage',
  'kepengurusanDisplayMode',
  'committeeDisplayStyle',
  'kajianDisplayMode',
] as const;
const NULLABLE_STRING_FIELDS = ['adzanDefaultSoundUrl', 'iqomahBeepUrl'] as const;
const BOOL_FIELDS = [
  'qrisEnabled',
  'kepengurusanEnabled',
  'kajianEnabled',
  'kasEnabled',
  'tickerInfoEnabled',
  'haditsFullscreenEnabled',
  'silentNoticeEnabled',
  'phbiEnabled',
  'fridayBannerEnabled',
] as const;
const INT_FIELDS = ['backgroundSlideshowIntervalSec', 'silentNoticeDurationSec'] as const;
const FLOAT_FIELDS = ['fontScale', 'prayerTimesScale'] as const;

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  // Dibuat dengan nilai default kalau belum ada (satu masjid = satu baris) — sama pola
  // dengan TvDisplaySettings (Tahap 7).
  const theme = await prisma.displayTheme.upsert({
    where: { mosqueId },
    create: { mosqueId },
    update: {},
  });

  return NextResponse.json({
    theme: {
      ...theme,
      id: theme.id.toString(),
      mosqueId: theme.mosqueId.toString(),
      backgroundImages: (theme.backgroundImages as string[] | null) ?? [],
      adzanSoundByPrayer: theme.adzanSoundByPrayer ?? null,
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
  for (const field of STRING_FIELDS) {
    if (typeof body?.[field] === 'string') data[field] = body[field];
  }
  for (const field of NULLABLE_STRING_FIELDS) {
    if (typeof body?.[field] === 'string' || body?.[field] === null) data[field] = body?.[field] || null;
  }
  for (const field of BOOL_FIELDS) {
    if (typeof body?.[field] === 'boolean') data[field] = body[field];
  }
  for (const field of INT_FIELDS) {
    if (Number.isFinite(Number(body?.[field]))) data[field] = Math.max(0, Math.round(Number(body[field])));
  }
  for (const field of FLOAT_FIELDS) {
    if (Number.isFinite(Number(body?.[field]))) data[field] = Number(body[field]);
  }
  if (Array.isArray(body?.backgroundImages)) {
    data.backgroundImages = body.backgroundImages.filter((u: unknown) => typeof u === 'string' && u.trim());
  }
  if (body?.adzanSoundByPrayer && typeof body.adzanSoundByPrayer === 'object') {
    data.adzanSoundByPrayer = body.adzanSoundByPrayer;
  }

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.displayTheme.upsert({
    where: { mosqueId },
    create: { mosqueId, ...data },
    update: data,
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'display_theme.updated',
    entityType: 'display_theme',
    entityId: updated.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
