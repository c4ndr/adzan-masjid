import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { createPasswordResetToken } from '@/lib/manajemen/password-reset';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const member = await prisma.member.findUnique({ where: { id: BigInt(id) }, include: { user: true } });
  if (!member) return NextResponse.json({ error: 'Pengurus tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, member.mosqueId, 'manageMembers');
  if ('error' in guard) return guard.error;

  const token = await createPasswordResetToken(member.userId);

  await writeAuditLog({
    mosqueId: member.mosqueId,
    userId: user.id,
    action: 'member.password_reset_link_created',
    entityType: 'user',
    entityId: member.userId.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ passwordResetLink: `/manajemen/reset-password?token=${token}` });
}
