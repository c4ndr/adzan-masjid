import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { validateAttachmentFile, sniffFileType } from '@/lib/manajemen/file-validation';
import { saveAttachment, readAttachment } from '@/lib/manajemen/attachment-storage';
import { signPrivateFileAccess, verifyPrivateFileAccess } from '@/lib/manajemen/signed-url';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const asset = await prisma.asset.findUnique({ where: { id: BigInt(id) } });
  if (!asset) return NextResponse.json({ error: 'Aset tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(user, asset.mosqueId, 'manageAssets');
  if ('error' in guard) return guard.error;

  const formData = await req.formData().catch(() => null);
  const file = formData?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateAttachmentFile(bytes);
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

  const { filePath } = await saveAttachment(bytes, validation.mimeType);
  const updated = await prisma.asset.update({ where: { id: asset.id }, data: { photoPath: filePath } });

  await writeAuditLog({
    mosqueId: asset.mosqueId,
    userId: user.id,
    action: 'asset.photo_updated',
    entityType: 'asset',
    entityId: asset.id.toString(),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    photoUrl: `/api/manajemen/assets/${updated.id}/photo?token=${signPrivateFileAccess('asset-photo', updated.id)}`,
  });
}

// BR 8.9: foto aset privat, cuma lewat URL bertanda tangan kedaluwarsa 10 menit — sama
// seperti bukti transaksi.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get('token');

  const verifiedId = token ? verifyPrivateFileAccess('asset-photo', token) : null;
  if (!verifiedId || verifiedId.toString() !== id) {
    return NextResponse.json({ error: 'Tautan tidak valid atau sudah kedaluwarsa' }, { status: 401 });
  }

  const asset = await prisma.asset.findUnique({ where: { id: verifiedId } });
  if (!asset || !asset.photoPath) return NextResponse.json({ error: 'Tidak ditemukan' }, { status: 404 });

  const data = await readAttachment(asset.photoPath);
  // Tabel "assets" (bagian 5 PRD) tidak punya kolom mime_type sendiri — tipe disniff ulang
  // dari isi file, sama seperti validasi saat upload.
  const mimeType = sniffFileType(new Uint8Array(data)) ?? 'application/octet-stream';
  return new NextResponse(new Uint8Array(data), {
    headers: { 'Content-Type': mimeType, 'Cache-Control': 'private, no-store' },
  });
}
