import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';
import { hardDeleteFund } from '@/lib/manajemen/finance';

// BR-12: pos dana yang sudah dipakai transaksi secara normal TIDAK dihapus, cuma
// dinonaktifkan lewat PATCH isActive di bawah ini. Handler DELETE di akhir file ini ADA
// (di luar BR-12, atas permintaan eksplisit pemilik) — lihat hardDeleteFund di finance.ts.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const fund = await prisma.fund.findUnique({ where: { id: BigInt(id) } });
  if (!fund) return NextResponse.json({ error: 'Pos dana tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, fund.mosqueId, 'manageFundsCategories');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body?.description === 'string' || body?.description === null) data.description = body.description;
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;
  if (typeof body?.sortOrder === 'number') data.sortOrder = body.sortOrder;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.fund.update({ where: { id: fund.id }, data });

  await writeAuditLog({
    mosqueId: fund.mosqueId,
    userId: user.id,
    action: 'fund.updated',
    entityType: 'fund',
    entityId: fund.id.toString(),
    before: { name: fund.name, isActive: fund.isActive },
    after: { name: updated.name, isActive: updated.isActive },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ fund: { id: updated.id.toString(), name: updated.name, isActive: updated.isActive } });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const fund = await prisma.fund.findUnique({ where: { id: BigInt(id) } });
  if (!fund) return NextResponse.json({ error: 'Pos dana tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, fund.mosqueId, 'hardDeleteFund');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const confirmText = typeof body?.confirm === 'string' ? body.confirm : '';

  const result = await hardDeleteFund(fund.id, user.id, confirmText, getClientIp(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  return NextResponse.json({ ok: true, deletedIds: result.deletedIds });
}
