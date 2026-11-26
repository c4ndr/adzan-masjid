import { NextRequest, NextResponse } from 'next/server';
import { consumePairingCode } from '@/lib/manajemen/display';

// Publik (TANPA login) — TV polling ini tiap beberapa detik menunggu admin konfirmasi di
// HP-nya. Sekali status "claimed" terkirim, baris kodenya langsung dihapus (sekali pakai).
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const result = await consumePairingCode(code.toUpperCase());

  if (result.status === 'expired') {
    return NextResponse.json({ status: 'expired' }, { status: 404 });
  }
  return NextResponse.json(result);
}
