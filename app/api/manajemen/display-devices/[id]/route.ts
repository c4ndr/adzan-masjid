import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

// Beda dari /revoke (soft — tetap tampil "Dicabut" di daftar): ini hapus barisnya sama sekali,
// buat bersih-bersih perangkat lama/percobaan dari daftar. Token perangkat otomatis ikut mati
// karena baris lookupnya sudah tidak ada (sama efeknya buat TV seperti dicabut).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const device = await prisma.displayDevice.findUnique({ where: { id: BigInt(id) } });
  if (!device) return NextResponse.json({ error: 'Perangkat tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, device.mosqueId, 'manageTvDisplay');
  if ('error' in guard) return guard.error;

  await prisma.displayDevice.delete({ where: { id: device.id } });

  await writeAuditLog({
    mosqueId: device.mosqueId,
    userId: user.id,
    action: 'display_device.deleted',
    entityType: 'display_device',
    entityId: device.id.toString(),
    before: { name: device.name },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
