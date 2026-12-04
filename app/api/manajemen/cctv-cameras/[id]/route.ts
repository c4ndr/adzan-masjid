import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import { encryptRtspUrl, updateMediamtxPath, removeMediamtxPath, decryptRtspUrl } from '@/lib/manajemen/cctv';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const camera = await prisma.cctvCamera.findUnique({ where: { id: BigInt(id) } });
  if (!camera) return NextResponse.json({ error: 'Kamera tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, camera.mosqueId, 'manageCctv');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;
  if (typeof body?.includeInSlideRotation === 'boolean') data.includeInSlideRotation = body.includeInSlideRotation;
  if (Number.isFinite(Number(body?.durationSeconds))) data.durationSeconds = Math.max(5, Math.round(Number(body.durationSeconds)));
  if (Number.isFinite(Number(body?.sortOrder))) data.sortOrder = Math.round(Number(body.sortOrder));

  const rtspUrlInput: string = typeof body?.rtspUrl === 'string' ? body.rtspUrl.trim() : '';
  let newRtspUrl: string | null = null;
  if (rtspUrlInput) {
    if (!/^rtsp:\/\//i.test(rtspUrlInput)) {
      return NextResponse.json({ error: 'RTSP URL harus diawali rtsp://' }, { status: 400 });
    }
    newRtspUrl = rtspUrlInput;
    data.rtspUrlEncrypted = encryptRtspUrl(rtspUrlInput);
  }

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  await prisma.cctvCamera.update({ where: { id: camera.id }, data });

  const relay = await updateMediamtxPath(camera.streamKey, newRtspUrl ?? decryptRtspUrl(camera.rtspUrlEncrypted));

  await writeAuditLog({
    mosqueId: camera.mosqueId,
    userId: user.id,
    action: 'cctv_camera.updated',
    entityType: 'cctv_camera',
    entityId: camera.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true, relayWarning: relay.ok ? null : relay.error });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const camera = await prisma.cctvCamera.findUnique({ where: { id: BigInt(id) } });
  if (!camera) return NextResponse.json({ error: 'Kamera tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, camera.mosqueId, 'manageCctv');
  if ('error' in guard) return guard.error;

  await prisma.cctvCamera.delete({ where: { id: camera.id } });
  await removeMediamtxPath(camera.streamKey);

  await writeAuditLog({
    mosqueId: camera.mosqueId,
    userId: user.id,
    action: 'cctv_camera.deleted',
    entityType: 'cctv_camera',
    entityId: camera.id.toString(),
    before: { name: camera.name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
