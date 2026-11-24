import { NextResponse } from 'next/server';
import type { Member } from '@prisma/client';
import type { SessionUser } from '@/lib/manajemen/session';
import { getMembership } from '@/lib/manajemen/access';
import { roleCan, type ManagementAction } from '@/lib/manajemen/rbac';

// Dipakai di awal tiap route handler yang butuh mosque_id + peran tertentu — satu tempat
// yang menjamin "pengguna masjid A ditolak akses data masjid B" (member tidak ketemu untuk
// mosque_id itu) DAN pengecekan peran (BR tabel 3), bukan dua pengecekan terpisah yang bisa
// lupa salah satu.
export async function requireAction(
  user: SessionUser,
  mosqueId: bigint,
  action: ManagementAction
): Promise<{ member: Member } | { error: NextResponse }> {
  const member = await getMembership(user.id, mosqueId);
  if (!member) {
    return { error: NextResponse.json({ error: 'Tidak punya akses ke masjid ini' }, { status: 403 }) };
  }
  if (!roleCan(member.role, action)) {
    return { error: NextResponse.json({ error: 'Peran Anda tidak punya akses ini' }, { status: 403 }) };
  }
  return { member };
}
