import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { hashPassword, DEFAULT_RESET_PASSWORD } from '@/lib/manajemen/password';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

// Ganti dari tautan reset sekali pakai (dipensiunkan — tidak ada layanan email di project ini,
// jadi tautannya harus di-relay manual) ke cara lebih sederhana: langsung set ulang ke password
// bawaan tetap, Ketua kasih tahu manual (WhatsApp dst), pemiliknya wajib ganti sendiri lewat
// /manajemen/ganti-password begitu login (mustResetPassword dipaksa true, lihat layout.tsx).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const member = await prisma.member.findUnique({ where: { id: BigInt(id) }, include: { user: true } });
  if (!member) return NextResponse.json({ error: 'Pengurus tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, member.mosqueId, 'manageMembers');
  if ('error' in guard) return guard.error;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: member.userId },
      data: { passwordHash: await hashPassword(DEFAULT_RESET_PASSWORD), mustResetPassword: true },
    }),
    // Semua sesi aktif akun ini dicabut — password lama (kalau dia tahu) jadi tidak berlaku lagi.
    prisma.session.updateMany({ where: { userId: member.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);

  await writeAuditLog({
    mosqueId: member.mosqueId,
    userId: user.id,
    action: 'member.password_reset_to_default',
    entityType: 'user',
    entityId: member.userId.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ defaultPassword: DEFAULT_RESET_PASSWORD });
}
