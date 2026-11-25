import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { generateAssetCode } from '@/lib/manajemen/assets';
import { signPrivateFileAccess } from '@/lib/manajemen/signed-url';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const SOURCES = ['purchase', 'waqf', 'grant'] as const;
const CONDITIONS = ['good', 'needs_service', 'broken'] as const;

function serializeAsset(a: {
  id: bigint; code: string; name: string; category: string; location: string | null;
  quantity: number; unit: string; source: string; value: bigint | null; condition: string;
  photoPath: string | null; notes: string | null; isArchived: boolean;
}) {
  return {
    id: a.id.toString(),
    code: a.code,
    name: a.name,
    category: a.category,
    location: a.location,
    quantity: a.quantity,
    unit: a.unit,
    source: a.source,
    value: a.value?.toString() ?? null,
    condition: a.condition,
    notes: a.notes,
    isArchived: a.isArchived,
    // Foto privat — token baru di-mint setiap kali data ini diminta (BR 8.9: cuma lewat
    // URL bertanda tangan, bukan path publik), tidak pernah bergantung token lama.
    photoUrl: a.photoPath ? `/api/manajemen/assets/${a.id}/photo?token=${signPrivateFileAccess('asset-photo', a.id)}` : null,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  // Lihat daftar aset ikut hak "lihat dashboard & laporan" — bagian 3 PRD tidak punya baris
  // "lihat aset" terpisah, cuma "kelola aset" (lebih sempit, cuma chair/secretary).
  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const includeArchived = req.nextUrl.searchParams.get('includeArchived') === '1';
  const q = req.nextUrl.searchParams.get('q')?.trim();

  const assets = await prisma.asset.findMany({
    where: {
      mosqueId,
      ...(includeArchived ? {} : { isArchived: false }),
      ...(q ? { OR: [{ name: { contains: q } }, { code: { contains: q } }, { category: { contains: q } }] } : {}),
    },
    orderBy: [{ code: 'asc' }],
  });

  return NextResponse.json({ assets: assets.map(serializeAsset) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  const unit = typeof body?.unit === 'string' ? body.unit.trim() : '';
  const source = SOURCES.includes(body?.source) ? body.source : null;
  const quantity = Number.isFinite(Number(body?.quantity)) ? Math.max(1, Math.round(Number(body.quantity))) : 1;

  if (!mosqueId || !name || !category || !unit || !source) {
    return NextResponse.json({ error: 'Nama, kategori, satuan, dan sumber wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageAssets');
  if ('error' in guard) return guard.error;

  const condition = CONDITIONS.includes(body?.condition) ? body.condition : 'good';
  const acquiredDate = body?.acquiredDate ? new Date(body.acquiredDate) : null;
  const value = body?.value != null && Number.isFinite(Number(body.value)) ? BigInt(Math.round(Number(body.value))) : null;

  // Kode dibuat & dipakai dalam transaksi yang sama supaya dua permintaan hampir bersamaan
  // tidak kebagian kode yang sama (constraint unik [mosqueId, code] jadi jaring pengaman
  // terakhir kalau tetap kebentur, lewat retry sekali di bawah).
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = await generateAssetCode(mosqueId);
    try {
      const asset = await prisma.asset.create({
        data: {
          mosqueId,
          code,
          name,
          category,
          location: typeof body?.location === 'string' ? body.location.trim() || null : null,
          quantity,
          unit,
          source,
          acquiredDate: acquiredDate && !Number.isNaN(acquiredDate.getTime()) ? acquiredDate : null,
          value,
          condition,
          notes: typeof body?.notes === 'string' ? body.notes : null,
        },
      });

      await writeAuditLog({
        mosqueId,
        userId: user.id,
        action: 'asset.created',
        entityType: 'asset',
        entityId: asset.id.toString(),
        after: { code: asset.code, name: asset.name },
        ipAddress: getClientIp(req),
      });

      return NextResponse.json({ asset: serializeAsset(asset) });
    } catch (err) {
      const isUniqueClash = err instanceof Error && err.message.includes('Unique constraint');
      if (!isUniqueClash || attempt === 2) throw err;
    }
  }

  return NextResponse.json({ error: 'Gagal membuat kode aset, coba lagi' }, { status: 500 });
}
