import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';
import { getCurrentUser, hashToken, SESSION_COOKIE } from '@/lib/manajemen/session';
import { verifyPassword, hashPassword, validatePasswordStrength } from '@/lib/manajemen/password';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

// Ganti password sendiri sambil sudah login — beda dari dulu (tautan reset sekali pakai yang
// sudah dipensiunkan). Perlu masukkan password LAMA (bukan cuma sesi aktif) supaya sesi yang
// "dicuri" tapi tidak tahu passwordnya tidak bisa diam-diam mengambil alih akun.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

  const weakness = validatePasswordStrength(newPassword);
  if (weakness) return NextResponse.json({ error: weakness }, { status: 400 });

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser || !(await verifyPassword(currentPassword, dbUser.passwordHash))) {
    return NextResponse.json({ error: 'Password sekarang salah' }, { status: 400 });
  }

  // Sesi yang sedang dipakai sekarang SENGAJA dikecualikan (2 Des 2026, permintaan pemilik) —
  // berbeda dari reset oleh Ketua (yang mencabut semua sesi karena pemiliknya belum tentu
  // yang mengetik di situ). Di sini orangnya sudah membuktikan tahu password LAMA, jadi aman
  // dibiarkan tetap login dan langsung lanjut ke dashboard tanpa diminta masuk ulang.
  const store = await cookies();
  const currentTokenHash = hashToken(store.get(SESSION_COOKIE)?.value ?? '');

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(newPassword), mustResetPassword: false },
    }),
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null, tokenHash: { not: currentTokenHash } },
      data: { revokedAt: new Date() },
    }),
  ]);

  await writeAuditLog({
    mosqueId: null,
    userId: user.id,
    action: 'user.password_changed_self',
    entityType: 'user',
    entityId: user.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
