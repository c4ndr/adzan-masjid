import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { isValidRole } from '@/lib/manajemen/access';
import { createPasswordResetToken } from '@/lib/manajemen/password-reset';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'manageMembers');
  if ('error' in guard) return guard.error;

  const members = await prisma.member.findMany({
    where: { mosqueId },
    include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true } } },
    orderBy: { createdAt: 'asc' },
  });

  return NextResponse.json({
    members: members.map((m) => ({
      id: m.id.toString(),
      role: m.role,
      isActive: m.isActive,
      name: m.user.name,
      email: m.user.email,
      lastLoginAt: m.user.lastLoginAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role = typeof body?.role === 'string' ? body.role : '';

  if (!mosqueId || !name || !email || !isValidRole(role)) {
    return NextResponse.json({ error: 'Data tidak lengkap atau peran tidak valid' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'manageMembers');
  if ('error' in guard) return guard.error;

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    const existingMember = await prisma.member.findUnique({
      where: { mosqueId_userId: { mosqueId, userId: existingUser.id } },
    });
    if (existingMember) {
      return NextResponse.json({ error: 'Email ini sudah terdaftar sebagai pengurus masjid ini' }, { status: 409 });
    }
  }

  const ip = getClientIp(req);
  const result = await prisma.$transaction(async (tx) => {
    const targetUser =
      existingUser ??
      (await tx.user.create({
        data: {
          name,
          email,
          // Belum punya password sampai Ketua membagikan tautan reset — lihat
          // createPasswordResetToken di bawah. Hash acak ini sengaja tidak bisa dipakai login.
          passwordHash: `unset:${crypto.randomUUID()}`,
          mustResetPassword: true,
        },
      }));

    const member = await tx.member.create({
      data: { mosqueId, userId: targetUser.id, role },
    });

    return { targetUser, member };
  });

  const resetToken = await createPasswordResetToken(result.targetUser.id);

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'member.created',
    entityType: 'member',
    entityId: result.member.id.toString(),
    after: { email, role },
    ipAddress: ip,
  });

  return NextResponse.json({
    member: { id: result.member.id.toString(), role: result.member.role, isActive: true, name, email },
    passwordResetLink: `/manajemen/reset-password?token=${resetToken}`,
  });
}
