import { NextRequest, NextResponse } from 'next/server';
import { validatePasswordStrength, hashPassword } from '@/lib/manajemen/password';
import { consumePasswordResetToken } from '@/lib/manajemen/password-reset';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token : '';
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

  if (!token) return NextResponse.json({ error: 'Tautan tidak valid' }, { status: 400 });

  const weakness = validatePasswordStrength(newPassword);
  if (weakness) return NextResponse.json({ error: weakness }, { status: 400 });

  const result = await consumePasswordResetToken(token, await hashPassword(newPassword));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  return NextResponse.json({ ok: true });
}
