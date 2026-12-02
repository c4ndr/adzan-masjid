import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';
import { verifyPassword } from '@/lib/manajemen/password';
import { createSession, SESSION_COOKIE } from '@/lib/manajemen/session';
import { recordLoginAttempt } from '@/lib/manajemen/rate-limit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!email || !password) {
    return NextResponse.json({ error: 'Email dan password wajib diisi' }, { status: 400 });
  }

  // BR 8.2 (lockout per akun/IP) dicabut total 2 Des 2026 atas permintaan eksplisit pemilik --
  // tidak ada batasan percobaan login sama sekali lagi. recordLoginAttempt() di bawah tetap
  // jalan buat audit log (viewAuditLog), cuma tidak lagi dipakai buat memblokir apa pun.
  const user = await prisma.user.findUnique({ where: { email } });
  const ok = user ? await verifyPassword(password, user.passwordHash) : false;

  if (!user || !ok) {
    await recordLoginAttempt({ email, ipAddress: ip, success: false });
    return NextResponse.json({ error: 'Email atau password salah' }, { status: 401 });
  }

  await recordLoginAttempt({ email, ipAddress: ip, success: true, userId: user.id });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  const token = await createSession(user.id, { ipAddress: ip, userAgent: req.headers.get('user-agent') });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 8 * 60 * 60,
  });

  return NextResponse.json({
    user: { id: user.id.toString(), name: user.name, email: user.email, mustResetPassword: user.mustResetPassword },
  });
}
