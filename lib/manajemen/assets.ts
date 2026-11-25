import { prisma } from '@/lib/db';
import type { AssetCondition } from '@prisma/client';

// BR-40: kode otomatis per masjid "INV-001", "INV-002", ... Dicari dari kode TERBESAR yang
// pernah dipakai (termasuk aset yang sudah diarsipkan) supaya tidak pernah dipakai ulang.
export async function generateAssetCode(mosqueId: bigint): Promise<string> {
  const assets = await prisma.asset.findMany({ where: { mosqueId }, select: { code: true } });
  let max = 0;
  for (const a of assets) {
    const match = /^INV-(\d+)$/.exec(a.code);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  }
  return `INV-${String(max + 1).padStart(3, '0')}`;
}

export interface AssetUpdateInput {
  name?: string;
  category?: string;
  location?: string | null;
  quantity?: number;
  unit?: string;
  value?: bigint | null;
  condition?: AssetCondition;
  notes?: string | null;
  photoPath?: string | null;
  isArchived?: boolean;
}

// BR-41: perubahan kondisi atau lokasi dicatat sebagai riwayat (satu baris per field yang
// benar-benar berubah nilainya) — field lain diupdate langsung tanpa riwayat.
export async function updateAssetFields(
  assetId: bigint,
  input: AssetUpdateInput,
  changedBy: bigint
) {
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!asset) return null;

  const data: Record<string, unknown> = {};
  const historyRows: { mosqueId: bigint; assetId: bigint; field: string; oldValue: string | null; newValue: string | null; changedBy: bigint }[] = [];

  if (input.condition !== undefined && input.condition !== asset.condition) {
    data.condition = input.condition;
    historyRows.push({ mosqueId: asset.mosqueId, assetId, field: 'condition', oldValue: asset.condition, newValue: input.condition, changedBy });
  }
  if (input.location !== undefined && input.location !== asset.location) {
    data.location = input.location;
    historyRows.push({ mosqueId: asset.mosqueId, assetId, field: 'location', oldValue: asset.location, newValue: input.location, changedBy });
  }
  if (input.name !== undefined) data.name = input.name;
  if (input.category !== undefined) data.category = input.category;
  if (input.quantity !== undefined) data.quantity = input.quantity;
  if (input.unit !== undefined) data.unit = input.unit;
  if (input.value !== undefined) data.value = input.value;
  if (input.notes !== undefined) data.notes = input.notes;
  if (input.photoPath !== undefined) data.photoPath = input.photoPath;
  if (input.isArchived !== undefined) data.isArchived = input.isArchived;

  if (Object.keys(data).length === 0) return asset;

  const [updated] = await prisma.$transaction([
    prisma.asset.update({ where: { id: assetId }, data }),
    ...historyRows.map((h) => prisma.assetHistory.create({ data: h })),
  ]);

  return updated;
}
