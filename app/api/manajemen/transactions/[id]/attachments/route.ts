import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { validateAttachmentFile } from '@/lib/manajemen/file-validation';
import { saveAttachment } from '@/lib/manajemen/attachment-storage';
import { signAttachmentAccess } from '@/lib/manajemen/signed-url';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const transaction = await prisma.transaction.findUnique({ where: { id: BigInt(id) } });
  if (!transaction) return NextResponse.json({ error: 'Transaksi tidak ditemukan' }, { status: 404 });

  const guard = await requireAction(
    user,
    transaction.mosqueId,
    transaction.direction === 'in' ? 'recordIncome' : 'recordExpense'
  );
  if ('error' in guard) return guard.error;

  const formData = await req.formData().catch(() => null);
  const file = formData?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  // BR 8.8: dicek dari ISI file (magic bytes), bukan ekstensi nama — file .php yang
  // di-rename .jpg akan ketahuan di sini dan ditolak.
  const validation = validateAttachmentFile(bytes);
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

  const { filePath } = await saveAttachment(bytes, validation.mimeType);

  const attachment = await prisma.transactionAttachment.create({
    data: {
      mosqueId: transaction.mosqueId,
      transactionId: transaction.id,
      filePath,
      mimeType: validation.mimeType,
      sizeBytes: bytes.length,
      uploadedBy: user.id,
    },
  });

  await writeAuditLog({
    mosqueId: transaction.mosqueId,
    userId: user.id,
    action: 'transaction.attachment_added',
    entityType: 'transaction',
    entityId: transaction.id.toString(),
    after: { attachmentId: attachment.id.toString(), mimeType: validation.mimeType },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    attachment: {
      id: attachment.id.toString(),
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      url: `/api/manajemen/attachments/${attachment.id}?token=${signAttachmentAccess(attachment.id)}`,
    },
  });
}
