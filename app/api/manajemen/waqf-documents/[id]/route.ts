import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { readAttachment } from '@/lib/manajemen/attachment-storage';
import { sniffFileType } from '@/lib/manajemen/file-validation';
import { verifyPrivateFileAccess } from '@/lib/manajemen/signed-url';

// BR-42 + BR 8.9: dokumen wakaf cuma bisa dibuka lewat URL bertanda tangan yang dimint
// SETELAH cek peran Ketua/Sekretaris di GET /api/manajemen/waqf-documents — endpoint ini
// sendiri tidak cek sesi lagi, tokennya sendiri yang jadi buktinya.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get('token');

  const verifiedId = token ? verifyPrivateFileAccess('waqf-document', token) : null;
  if (!verifiedId || verifiedId.toString() !== id) {
    return NextResponse.json({ error: 'Tautan tidak valid atau sudah kedaluwarsa' }, { status: 401 });
  }

  const document = await prisma.waqfDocument.findUnique({ where: { id: verifiedId } });
  if (!document) return NextResponse.json({ error: 'Tidak ditemukan' }, { status: 404 });

  const data = await readAttachment(document.filePath);
  const mimeType = sniffFileType(new Uint8Array(data)) ?? 'application/octet-stream';
  return new NextResponse(new Uint8Array(data), {
    headers: { 'Content-Type': mimeType, 'Cache-Control': 'private, no-store' },
  });
}
