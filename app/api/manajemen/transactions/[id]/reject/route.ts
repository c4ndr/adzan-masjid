import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { rejectTransaction } from '@/lib/manajemen/finance';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const transaction = await prisma.transaction.findUnique({ where: { id: BigInt(id) } });
  if (!transaction) return NextResponse.json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, transaction.mosqueId, 'approveRejectExpense');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!reason) return NextResponse.json({ error: 'Alasan penolakan wajib diisi' }, { status: 400 });

  const result = await rejectTransaction(transaction.id, user.id, reason, getClientIp(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  return NextResponse.json({ transaction: { id: result.transaction.id.toString(), status: result.transaction.status } });
}
