import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { validateAttachmentFile } from '@/lib/manajemen/file-validation';
import { saveAttachment } from '@/lib/manajemen/attachment-storage';
import { signPrivateFileAccess } from '@/lib/manajemen/signed-url';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

// BR-42: dokumen aset wakaf cuma bisa dibuka Ketua & Sekretaris — dicek di sini (lewat
// rbac.ts openWaqfDocuments) buat LIST-nya saja, bukan cuma waktu buka filenya.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'openWaqfDocuments');
  if ('error' in guard) return guard.error;

  const documents = await prisma.waqfDocument.findMany({
    where: { mosqueId },
    orderBy: { createdAt: 'desc' },
  });

  // BR 8.15: "akses dokumen wakaf" wajib masuk audit log — dicatat di sini (saat tautan
  // akses diberikan ke pengguna ini), karena endpoint unduh filenya sendiri cuma dibuktikan
  // lewat token, tanpa sesi/identitas pengguna lagi (lihat [id]/route.ts).
  if (documents.length > 0) {
    await writeAuditLog({
      mosqueId,
      userId: user.id,
      action: 'waqf_document.accessed',
      entityType: 'waqf_document',
      after: { count: documents.length },
      ipAddress: getClientIp(req),
    });
  }

  return NextResponse.json({
    documents: documents.map((d) => ({
      id: d.id.toString(),
      title: d.title,
      description: d.description,
      createdAt: d.createdAt,
      // BR 8.9: token baru setiap kali daftar ini diminta, setelah hak akses di atas dicek.
      url: `/api/manajemen/waqf-documents/${d.id}?token=${signPrivateFileAccess('waqf-document', d.id)}`,
    })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const formData = await req.formData().catch(() => null);
  const mosqueId = BigInt((formData?.get('mosqueId') as string) || '0');
  const title = typeof formData?.get('title') === 'string' ? (formData.get('title') as string).trim() : '';
  const file = formData?.get('file');

  if (!mosqueId || !title || !(file instanceof File)) {
    return NextResponse.json({ error: 'Judul dan file wajib diisi' }, { status: 400 });
  }

  const guard = await requireAction(user, mosqueId, 'openWaqfDocuments');
  if ('error' in guard) return guard.error;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateAttachmentFile(bytes);
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

  const { filePath } = await saveAttachment(bytes, validation.mimeType);
  const description = formData?.get('description');

  const document = await prisma.waqfDocument.create({
    data: {
      mosqueId,
      title,
      description: typeof description === 'string' ? description : null,
      filePath,
      uploadedBy: user.id,
    },
  });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'waqf_document.uploaded',
    entityType: 'waqf_document',
    entityId: document.id.toString(),
    after: { title },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    document: { id: document.id.toString(), title: document.title, url: `/api/manajemen/waqf-documents/${document.id}?token=${signPrivateFileAccess('waqf-document', document.id)}` },
  });
}
