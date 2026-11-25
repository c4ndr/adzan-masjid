import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { roleCanSeeAttachments } from '@/lib/manajemen/rbac';
import { recordTransaction } from '@/lib/manajemen/finance';
import { getClientIp } from '@/lib/manajemen/request-ip';
import { utcDateOnly } from '@/lib/manajemen/date-utils';

function serializeTx(t: {
  id: bigint;
  direction: string;
  amount: bigint;
  trxDate: Date;
  description: string;
  donorName: string | null;
  donorNamePublic: boolean;
  status: string;
  isCorrected: boolean;
  correctionOfId: bigint | null;
  fund: { id: bigint; name: string };
  category: { id: bigint; name: string };
  program: { id: bigint; name: string } | null;
  _count?: { attachments: number };
}) {
  return {
    id: t.id.toString(),
    direction: t.direction,
    amount: t.amount.toString(),
    trxDate: t.trxDate.toISOString().slice(0, 10),
    description: t.description,
    donorName: t.donorName,
    donorNamePublic: t.donorNamePublic,
    status: t.status,
    isCorrected: t.isCorrected,
    correctionOfId: t.correctionOfId?.toString() ?? null,
    fund: { id: t.fund.id.toString(), name: t.fund.name },
    category: { id: t.category.id.toString(), name: t.category.name },
    program: t.program ? { id: t.program.id.toString(), name: t.program.name } : null,
    attachmentCount: t._count?.attachments ?? 0,
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const fundId = req.nextUrl.searchParams.get('fundId');
  const month = req.nextUrl.searchParams.get('month'); // format YYYY-MM

  const where: Record<string, unknown> = { mosqueId };
  if (fundId) where.fundId = BigInt(fundId);
  if (month) {
    const [y, m] = month.split('-').map(Number);
    where.trxDate = { gte: utcDateOnly(y, m - 1, 1), lt: utcDateOnly(y, m, 1) };
  }

  const transactions = await prisma.transaction.findMany({
    where,
    include: { fund: true, category: true, program: true, _count: { select: { attachments: true } } },
    orderBy: [{ trxDate: 'desc' }, { id: 'desc' }],
    take: 200,
  });

  return NextResponse.json({ transactions: transactions.map(serializeTx) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const direction = body?.direction === 'in' || body?.direction === 'out' ? body.direction : null;

  if (!mosqueId || !direction) return NextResponse.json({ error: 'Data tidak lengkap' }, { status: 400 });

  const action = direction === 'in' ? 'recordIncome' : 'recordExpense';
  const guard = await requireAction(user, mosqueId, action);
  if ('error' in guard) return guard.error;

  const amount = BigInt(Number.isFinite(Number(body.amount)) ? Math.round(Number(body.amount)) : 0);
  const trxDate = body?.trxDate ? new Date(body.trxDate) : null;

  if (!body?.fundId || !body?.categoryId || !trxDate || Number.isNaN(trxDate.getTime()) || !body?.description) {
    return NextResponse.json({ error: 'Data tidak lengkap' }, { status: 400 });
  }

  const result = await recordTransaction({
    mosqueId,
    fundId: BigInt(body.fundId),
    categoryId: BigInt(body.categoryId),
    programId: body?.programId ? BigInt(body.programId) : null,
    direction,
    amount,
    trxDate,
    description: String(body.description),
    donorName: typeof body.donorName === 'string' ? body.donorName : null,
    donorNamePublic: Boolean(body.donorNamePublic),
    createdBy: user.id,
    creatorRole: guard.member.role,
    ipAddress: getClientIp(req),
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  // Viewer tidak boleh lihat bukti (BR tabel 3) — kirim flag ini biar UI tahu apakah boleh
  // tawarkan upload bukti langsung setelah simpan.
  const canAttach = roleCanSeeAttachments(guard.member.role);

  return NextResponse.json({
    transaction: { id: result.transaction.id.toString(), status: result.transaction.status },
    canAttach,
  });
}
