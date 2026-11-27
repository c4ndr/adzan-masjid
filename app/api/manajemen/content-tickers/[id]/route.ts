import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const ticker = await prisma.contentTicker.findUnique({ where: { id: BigInt(id) } });
  if (!ticker) return NextResponse.json({ error: 'Konten tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, ticker.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};
  if (typeof body?.isActive === 'boolean') data.isActive = body.isActive;
  if (typeof body?.translation === 'string' || body?.translation === null) data.translation = body?.translation?.trim?.() || null;
  if (typeof body?.arabicText === 'string' || body?.arabicText === null) data.arabicText = body?.arabicText?.trim?.() || null;
  if (typeof body?.latinText === 'string' || body?.latinText === null) data.latinText = body?.latinText?.trim?.() || null;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  // Setelah perubahan, minimal satu dari ketiganya tetap harus terisi (tidak boleh kosong semua).
  const merged = {
    arabicText: 'arabicText' in data ? data.arabicText : ticker.arabicText,
    latinText: 'latinText' in data ? data.latinText : ticker.latinText,
    translation: 'translation' in data ? data.translation : ticker.translation,
  };
  if (!merged.arabicText && !merged.latinText && !merged.translation) {
    return NextResponse.json({ error: 'Isi minimal salah satu dari teks Arab/Latin/Terjemahan' }, { status: 400 });
  }

  await prisma.contentTicker.update({ where: { id: ticker.id }, data });

  await writeAuditLog({
    mosqueId: ticker.mosqueId,
    userId: user.id,
    action: 'content_ticker.updated',
    entityType: 'content_ticker',
    entityId: ticker.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const ticker = await prisma.contentTicker.findUnique({ where: { id: BigInt(id) } });
  if (!ticker) return NextResponse.json({ error: 'Konten tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, ticker.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.contentTicker.delete({ where: { id: ticker.id } });

  await writeAuditLog({
    mosqueId: ticker.mosqueId,
    userId: user.id,
    action: 'content_ticker.deleted',
    entityType: 'content_ticker',
    entityId: ticker.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
