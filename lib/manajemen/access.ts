import { prisma } from '@/lib/db';
import type { Member, MemberRole } from '@prisma/client';

// Dicek di SETIAP permintaan server (bukan cuma disembunyikan di UI) — mengembalikan null
// kalau user ini tidak punya keanggotaan aktif di masjid tersebut, termasuk kalau dia anggota
// aktif di masjid LAIN (BR Tahap 1: "pengguna masjid A ditolak saat mengakses data masjid B").
export async function getMembership(userId: bigint, mosqueId: bigint): Promise<Member | null> {
  return prisma.member.findFirst({
    where: { userId, mosqueId, isActive: true },
  });
}

// BR Tahap 1: Ketua terakhir (satu-satunya member aktif berperan chair) tidak boleh dinonaktifkan.
export async function isLastActiveChair(mosqueId: bigint, memberId: bigint): Promise<boolean> {
  const member = await prisma.member.findUnique({ where: { id: memberId } });
  if (!member || member.role !== 'chair' || !member.isActive) return false;

  const otherActiveChairs = await prisma.member.count({
    where: { mosqueId, role: 'chair', isActive: true, id: { not: memberId } },
  });
  return otherActiveChairs === 0;
}

export function isValidRole(value: string): value is MemberRole {
  return ['chair', 'treasurer', 'secretary', 'tv_operator', 'viewer'].includes(value);
}
