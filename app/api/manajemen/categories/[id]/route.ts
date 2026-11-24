import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

// BR-12: sama seperti pos dana — tidak ada DELETE, cuma nonaktifkan. Kategori sistem
// (isSystem) juga sengaja tidak boleh diubah namanya (BR 5.1 "kategori sistem tidak bisa
// diubah namanya").
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const category = await prisma.category.findUnique({ where: { id: BigInt(id) } });
  if (!category) return NextResponse.json({ error: 'Kategori tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, category.mosqueId, 'manageFundsCategories');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.name === 'string' && body.name.trim()) {
    if (category.isSystem) return NextResponse.json({ error: 'Nama kategori sistem tidak bisa diubah' }, { status: 400 });
    data.name = body.name.trim();
  }
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.category.update({ where: { id: category.id }, data });

  await writeAuditLog({
    mosqueId: category.mosqueId,
    userId: user.id,
    action: 'category.updated',
    entityType: 'category',
    entityId: category.id.toString(),
    before: { name: category.name, isActive: category.isActive },
    after: { name: updated.name, isActive: updated.isActive },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ category: { id: updated.id.toString(), name: updated.name, isActive: updated.isActive } });
}
