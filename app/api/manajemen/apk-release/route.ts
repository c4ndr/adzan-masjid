import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

// Fase 5 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md): pindahan Firestore
// settings/apk. Pakai folder publik /api/files (sama dengan slide media) — bukan folder
// privat lampiran — APK memang boleh diunduh bebas, tidak perlu URL bertanda tangan.
function serialize(a: { id: bigint; fileName: string; version: string; uploadedAt: Date; filePath: string }) {
  return {
    id: a.id.toString(),
    fileName: a.fileName,
    version: a.version,
    uploadedAt: a.uploadedAt,
    url: `/api/files/${encodeURIComponent(a.filePath)}`,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const release = await prisma.apkRelease.findUnique({ where: { mosqueId } });
  return NextResponse.json({ release: release ? serialize(release) : null });
}

export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const filePath = typeof body?.filePath === 'string' ? body.filePath.trim() : '';
  const fileName = typeof body?.fileName === 'string' ? body.fileName.trim() : '';
  const version = typeof body?.version === 'string' ? body.version.trim() : '';

  if (!mosqueId || !filePath || !fileName) {
    return NextResponse.json({ error: 'File APK wajib dipilih' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const release = await prisma.apkRelease.upsert({
    where: { mosqueId },
    create: { mosqueId, filePath, fileName, version: version || fileName },
    update: { filePath, fileName, version: version || fileName, uploadedAt: new Date() },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'apk_release.updated',
    entityType: 'apk_release',
    entityId: release.id.toString(),
    after: { fileName, version: release.version },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ release: serialize(release) });
}
