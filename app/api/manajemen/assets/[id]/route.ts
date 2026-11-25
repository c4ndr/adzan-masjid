import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { updateAssetFields } from '@/lib/manajemen/assets';
import { signPrivateFileAccess } from '@/lib/manajemen/signed-url';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const CONDITIONS = ['good', 'needs_service', 'broken'] as const;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const asset = await prisma.asset.findUnique({ where: { id: BigInt(id) } });
  if (!asset) return NextResponse.json({ error: 'Aset tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, asset.mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  // BR-41: riwayat perubahan kondisi/lokasi.
  const histories = await prisma.assetHistory.findMany({
    where: { assetId: asset.id },
    include: { changer: { select: { name: true } } },
    orderBy: { changedAt: 'desc' },
  });

  return NextResponse.json({
    asset: {
      id: asset.id.toString(),
      code: asset.code,
      name: asset.name,
      category: asset.category,
      location: asset.location,
      quantity: asset.quantity,
      unit: asset.unit,
      source: asset.source,
      acquiredDate: asset.acquiredDate?.toISOString().slice(0, 10) ?? null,
      value: asset.value?.toString() ?? null,
      condition: asset.condition,
      notes: asset.notes,
      isArchived: asset.isArchived,
      photoUrl: asset.photoPath ? `/api/manajemen/assets/${asset.id}/photo?token=${signPrivateFileAccess('asset-photo', asset.id)}` : null,
    },
    histories: histories.map((h) => ({
      id: h.id.toString(),
      field: h.field,
      oldValue: h.oldValue,
      newValue: h.newValue,
      changedByName: h.changer.name,
      changedAt: h.changedAt,
    })),
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const asset = await prisma.asset.findUnique({ where: { id: BigInt(id) } });
  if (!asset) return NextResponse.json({ error: 'Aset tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, asset.mosqueId, 'manageAssets');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const input: Parameters<typeof updateAssetFields>[1] = {};

  if (typeof body?.name === 'string' && body.name.trim()) input.name = body.name.trim();
  if (typeof body?.category === 'string' && body.category.trim()) input.category = body.category.trim();
  if (typeof body?.location === 'string' || body?.location === null) input.location = body?.location?.trim?.() || null;
  if (Number.isFinite(Number(body?.quantity))) input.quantity = Math.max(1, Math.round(Number(body.quantity)));
  if (typeof body?.unit === 'string' && body.unit.trim()) input.unit = body.unit.trim();
  if (body?.value === null) input.value = null;
  else if (body?.value != null && Number.isFinite(Number(body.value))) input.value = BigInt(Math.round(Number(body.value)));
  if (CONDITIONS.includes(body?.condition)) input.condition = body.condition;
  if (typeof body?.notes === 'string' || body?.notes === null) input.notes = body?.notes ?? null;
  if (typeof body?.isArchived === 'boolean') input.isArchived = body.isArchived;

  if (Object.keys(input).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await updateAssetFields(asset.id, input, user.id);
  if (!updated) return NextResponse.json({ error: 'Aset tidak ditemukan' }, { status: 404 });

  await writeAuditLog({
    mosqueId: asset.mosqueId,
    userId: user.id,
    action: 'asset.updated',
    entityType: 'asset',
    entityId: asset.id.toString(),
    before: { condition: asset.condition, location: asset.location },
    after: { condition: updated.condition, location: updated.location },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ asset: { id: updated.id.toString(), condition: updated.condition, isArchived: updated.isArchived } });
}
