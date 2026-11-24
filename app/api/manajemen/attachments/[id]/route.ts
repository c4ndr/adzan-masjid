import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyAttachmentAccess } from '@/lib/manajemen/signed-url';
import { readAttachment } from '@/lib/manajemen/attachment-storage';

// BR 8.9: bukti transaksi cuma lewat URL bertanda tangan yang kedaluwarsa 10 menit.
// Tidak ada jalur lain untuk ambil file ini (tidak publik, tidak cuma modal cek sesi
// biasa) — token-nya SENDIRI yang membuktikan hak akses sudah dicek saat tautan dibuat.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get('token');

  const verifiedId = token ? verifyAttachmentAccess(token) : null;
  if (!verifiedId || verifiedId.toString() !== id) {
    return NextResponse.json({ error: 'Tautan tidak valid atau sudah kedaluwarsa' }, { status: 401 });
  }

  const attachment = await prisma.transactionAttachment.findUnique({ where: { id: verifiedId } });
  if (!attachment) return NextResponse.json({ error: 'Tidak ditemukan' }, { status: 404 });

  const data = await readAttachment(attachment.filePath);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': attachment.mimeType,
      'Content-Length': String(attachment.sizeBytes),
      'Cache-Control': 'private, no-store',
    },
  });
}
