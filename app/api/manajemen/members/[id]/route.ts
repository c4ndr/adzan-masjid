import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { isValidRole, isLastActiveChair } from '@/lib/manajemen/access';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const memberId = BigInt(id);
  const existing = await prisma.member.findUnique({ where: { id: memberId } });
  if (!existing) return NextResponse.json({ error: 'Pengurus tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageMembers');
  if ('error' in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const data: { role?: 'chair' | 'treasurer' | 'secretary' | 'tv_operator' | 'viewer'; isActive?: boolean } = {};

  if (body?.role !== undefined) {
    if (!isValidRole(body.role)) return NextResponse.json({ error: 'Peran tidak valid' }, { status: 400 });
    data.role = body.role;
  }

  if (body?.isActive !== undefined) {
    if (body.isActive === false && (await isLastActiveChair(existing.mosqueId, memberId))) {
      return NextResponse.json(
        { error: 'Tidak bisa menonaktifkan Ketua terakhir. Tunjuk Ketua kedua dahulu.' },
        { status: 400 }
      );
    }
    data.isActive = body.isActive;
  }

  // Ganti dari chair ke peran lain, kalau dia Ketua satu-satunya, juga harus ditolak —
  // bukan cuma saat menonaktifkan.
  if (data.role && data.role !== 'chair' && existing.role === 'chair') {
    if (await isLastActiveChair(existing.mosqueId, memberId)) {
      return NextResponse.json(
        { error: 'Tidak bisa mengubah peran Ketua terakhir. Tunjuk Ketua kedua dahulu.' },
        { status: 400 }
      );
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });
  }

  const updated = await prisma.member.update({ where: { id: memberId }, data });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'member.updated',
    entityType: 'member',
    entityId: memberId.toString(),
    before: { role: existing.role, isActive: existing.isActive },
    after: { role: updated.role, isActive: updated.isActive },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ member: { id: updated.id.toString(), role: updated.role, isActive: updated.isActive } });
}

// Hapus keanggotaan (bukan akun User-nya — akun bisa dipakai di masjid lain, dan riwayat
// transaksi yang pernah dicatat/disetujui pengurus itu harus tetap utuh atribusinya).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const memberId = BigInt(id);
  const existing = await prisma.member.findUnique({ where: { id: memberId } });
  if (!existing) return NextResponse.json({ error: 'Pengurus tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, existing.mosqueId, 'manageMembers');
  if ('error' in guard) return guard.error;

  if (await isLastActiveChair(existing.mosqueId, memberId)) {
    return NextResponse.json(
      { error: 'Tidak bisa menghapus Ketua terakhir. Tunjuk Ketua kedua dahulu.' },
      { status: 400 }
    );
  }

  await prisma.member.delete({ where: { id: memberId } });

  await writeAuditLog({
    mosqueId: existing.mosqueId,
    userId: user.id,
    action: 'member.deleted',
    entityType: 'member',
    entityId: memberId.toString(),
    before: { role: existing.role, isActive: existing.isActive },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
