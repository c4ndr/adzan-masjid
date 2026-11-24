import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/manajemen/session';
import { prisma } from '@/lib/db';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const members = await prisma.member.findMany({
    where: { userId: user.id, isActive: true },
    include: { mosque: { select: { id: true, name: true } } },
  });

  return NextResponse.json({
    user: { id: user.id.toString(), name: user.name, email: user.email, mustResetPassword: user.mustResetPassword },
    memberships: members.map((m) => ({
      mosqueId: m.mosque.id.toString(),
      mosqueName: m.mosque.name,
      role: m.role,
    })),
  });
}
