import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { transferBetweenFunds } from '@/lib/manajemen/finance';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'transferBetweenFunds');
  if ('error' in guard) return guard.error;

  if (!body?.fromFundId || !body?.toFundId || !body?.amount || !body?.trxDate || !body?.description) {
    return NextResponse.json({ error: 'Data tidak lengkap' }, { status: 400 });
  }

  const result = await transferBetweenFunds({
    mosqueId,
    fromFundId: BigInt(body.fromFundId),
    toFundId: BigInt(body.toFundId),
    amount: BigInt(Math.round(Number(body.amount) || 0)),
    trxDate: new Date(body.trxDate),
    description: String(body.description),
    reason: typeof body.reason === 'string' ? body.reason : undefined,
    actorUserId: user.id,
    actorRole: guard.member.role,
    ipAddress: getClientIp(req),
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ transaction: { id: result.transaction.id.toString(), status: result.transaction.status } });
}
