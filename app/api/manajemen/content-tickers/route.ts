import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const CATEGORIES = ['hadith', 'prayer', 'intention', 'announcement'] as const;

function serialize(t: {
  id: bigint; category: string; arabicText: string | null; latinText: string | null; translation: string | null; isActive: boolean; sortOrder: number;
}) {
  return {
    id: t.id.toString(),
    category: t.category,
    arabicText: t.arabicText,
    latinText: t.latinText,
    translation: t.translation,
    isActive: t.isActive,
    sortOrder: t.sortOrder,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const tickers = await prisma.contentTicker.findMany({ where: { mosqueId }, orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }] });
  return NextResponse.json({ tickers: tickers.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const category = CATEGORIES.includes(body?.category) ? body.category : null;
  const arabicText = typeof body?.arabicText === 'string' ? body.arabicText.trim() || null : null;
  const latinText = typeof body?.latinText === 'string' ? body.latinText.trim() || null : null;
  const translation = typeof body?.translation === 'string' ? body.translation.trim() || null : null;

  // Ketiganya opsional sendiri-sendiri, tapi minimal satu harus diisi -- kalau kosong semua
  // tidak ada apa pun yang bisa ditampilkan di TV.
  if (!mosqueId || !category || (!arabicText && !latinText && !translation)) {
    return NextResponse.json({ error: 'Kategori wajib dipilih, dan isi minimal salah satu dari teks Arab/Latin/Terjemahan' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  const ticker = await prisma.contentTicker.create({
    data: {
      mosqueId,
      category,
      arabicText,
      latinText,
      translation,
      sortOrder: await prisma.contentTicker.count({ where: { mosqueId, category } }),
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'content_ticker.created',
    entityType: 'content_ticker',
    entityId: ticker.id.toString(),
    after: { category },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ticker: serialize(ticker) });
}
