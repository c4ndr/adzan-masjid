import { NextResponse } from 'next/server';
import { createPairingCode } from '@/lib/manajemen/display';

// Publik (TANPA login) — dipanggil TV sendiri saat belum punya token tersimpan. Lihat
// ~/.claude/plans/melodic-puzzling-teacup.md: TV cuma tampilkan kode ini, tidak pernah
// perlu mengetik apa pun.
export async function POST() {
  try {
    const { code, expiresAt } = await createPairingCode();
    return NextResponse.json({ code, expiresAt });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Gagal membuat kode' }, { status: 503 });
  }
}
