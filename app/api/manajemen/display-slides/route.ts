import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { saveDisplayMedia, resolveExistingMedia, guessMediaType } from '@/lib/manajemen/display';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import type { DisplaySlideType } from '@prisma/client';

const TYPES = ['media', 'friday_report', 'program_progress', 'fund_balances', 'qris', 'announcement'] as const;

function serialize(s: {
  id: bigint; type: string; isActive: boolean; sortOrder: number; durationSeconds: number;
  programId: bigint | null; mediaPath: string | null; announcementText: string | null;
  label: string | null; scheduleEnabled: boolean; startTime: string | null; endTime: string | null;
}) {
  return {
    id: s.id.toString(),
    type: s.type,
    isActive: s.isActive,
    sortOrder: s.sortOrder,
    durationSeconds: s.durationSeconds,
    programId: s.programId?.toString() ?? null,
    mediaUrl: s.mediaPath ? `/api/files/${encodeURIComponent(s.mediaPath)}` : null,
    mediaType: s.mediaPath ? guessMediaType(s.mediaPath) : null,
    announcementText: s.announcementText,
    label: s.label,
    scheduleEnabled: s.scheduleEnabled,
    startTime: s.startTime,
    endTime: s.endTime,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const slides = await prisma.displaySlide.findMany({ where: { mosqueId }, orderBy: { sortOrder: 'asc' } });
  return NextResponse.json({ slides: slides.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const formData = await req.formData().catch(() => null);
  const mosqueId = BigInt((formData?.get('mosqueId') as string) || '0');
  const typeRaw = formData?.get('type');
  const type: DisplaySlideType | null = TYPES.includes(typeRaw as DisplaySlideType) ? (typeRaw as DisplaySlideType) : null;

  if (!mosqueId || !type) return NextResponse.json({ error: 'mosqueId dan jenis slide wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const programIdRaw = formData!.get('programId');
  if (type === 'program_progress' && !programIdRaw) {
    return NextResponse.json({ error: 'Slide Progres Program wajib pilih program' }, { status: 400 });
  }

  let mediaPath: string | null = null;
  const file = formData!.get('file');
  const existingMediaPath = formData!.get('mediaPath');
  if (type === 'media') {
    if (file instanceof File) {
      const saved = await saveDisplayMedia(file);
      if ('error' in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
      mediaPath = saved.fileName;
    } else if (typeof existingMediaPath === 'string' && existingMediaPath) {
      const resolved = await resolveExistingMedia(existingMediaPath);
      if ('error' in resolved) return NextResponse.json({ error: resolved.error }, { status: 400 });
      mediaPath = resolved.fileName;
    } else {
      return NextResponse.json({ error: 'Slide Media wajib pilih file' }, { status: 400 });
    }
  }

  const durationRaw = formData!.get('durationSeconds');
  const sortOrder = await prisma.displaySlide.count({ where: { mosqueId } });

  const scheduleEnabled = formData!.get('scheduleEnabled') === '1';
  const startTime = formData!.get('startTime');
  const endTime = formData!.get('endTime');
  const label = formData!.get('label');

  const slide = await prisma.displaySlide.create({
    data: {
      mosqueId,
      type,
      sortOrder,
      durationSeconds: Number.isFinite(Number(durationRaw)) ? Math.max(1, Math.round(Number(durationRaw))) : 15,
      programId: programIdRaw ? BigInt(programIdRaw as string) : null,
      mediaPath,
      announcementText: typeof formData!.get('announcementText') === 'string' ? (formData!.get('announcementText') as string) : null,
      label: typeof label === 'string' ? label.trim() || null : null,
      scheduleEnabled: type === 'media' ? scheduleEnabled : false,
      startTime: type === 'media' && scheduleEnabled && typeof startTime === 'string' ? startTime : null,
      endTime: type === 'media' && scheduleEnabled && typeof endTime === 'string' ? endTime : null,
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'display_slide.created',
    entityType: 'display_slide',
    entityId: slide.id.toString(),
    after: { type },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ slide: serialize(slide) });
}
