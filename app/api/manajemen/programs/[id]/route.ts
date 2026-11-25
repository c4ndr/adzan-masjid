import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { programHasTransactions, isValidProgramStatus } from '@/lib/manajemen/programs';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const program = await prisma.program.findUnique({ where: { id: BigInt(id) } });
  if (!program) return NextResponse.json({ error: 'Program tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, program.mosqueId, 'managePrograms');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: Record<string, unknown> = {};

  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body?.description === 'string' || body?.description === null) data.description = body?.description;
  if (isValidProgramStatus(body?.status)) data.status = body.status;
  if (body?.fundId) {
    const fund = await prisma.fund.findFirst({ where: { id: BigInt(body.fundId), mosqueId: program.mosqueId } });
    if (!fund) return NextResponse.json({ error: 'Pos dana tidak ditemukan' }, { status: 400 });
    data.fundId = fund.id;
  }
  if (body?.budget != null && Number.isFinite(Number(body.budget))) data.budget = BigInt(Math.round(Number(body.budget)));
  if (body?.fundraisingTarget === null) data.fundraisingTarget = null;
  else if (body?.fundraisingTarget != null && Number.isFinite(Number(body.fundraisingTarget))) {
    data.fundraisingTarget = BigInt(Math.round(Number(body.fundraisingTarget)));
  }
  if (typeof body?.picName === 'string' || body?.picName === null) data.picName = body?.picName?.trim?.() || null;
  if (body?.startDate) {
    const d = new Date(body.startDate);
    if (!Number.isNaN(d.getTime())) data.startDate = d;
  }
  if (body?.targetDate === null) data.targetDate = null;
  else if (body?.targetDate) {
    const d = new Date(body.targetDate);
    if (!Number.isNaN(d.getTime())) data.targetDate = d;
  }

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const updated = await prisma.program.update({ where: { id: program.id }, data });

  await writeAuditLog({
    mosqueId: program.mosqueId,
    userId: user.id,
    action: 'program.updated',
    entityType: 'program',
    entityId: program.id.toString(),
    before: { status: program.status },
    after: { status: updated.status },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ program: { id: updated.id.toString(), status: updated.status } });
}

// BR-31: program yang sudah punya transaksi tidak bisa dihapus, hanya diarsipkan (lewat PATCH
// status=archived di atas). Hanya program TANPA transaksi sama sekali yang benar-benar dihapus.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const program = await prisma.program.findUnique({ where: { id: BigInt(id) } });
  if (!program) return NextResponse.json({ error: 'Program tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, program.mosqueId, 'managePrograms');
  if ('error' in guard) return guard.error;

  if (await programHasTransactions(program.id)) {
    return NextResponse.json(
      { error: 'Program ini sudah punya transaksi dan tidak bisa dihapus. Arsipkan saja program ini.' },
      { status: 400 }
    );
  }

  await prisma.program.delete({ where: { id: program.id } });

  await writeAuditLog({
    mosqueId: program.mosqueId,
    userId: user.id,
    action: 'program.deleted',
    entityType: 'program',
    entityId: program.id.toString(),
    before: { name: program.name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
