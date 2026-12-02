import type { TickerSegment } from '@/lib/types';

// Dipakai di SEMUA ticker Info TV (classic, "Kertas Pastel", "Tema Lengkap") supaya satu
// pengumuman yang ditandai penting bisa berkedip di tengah teks berjalan lainnya, tanpa
// mengubah cara ticker-ticker itu sendiri bekerja (tetap satu baris panjang + animasi
// `marquee` di CSS global, lihat app/globals.css) — komponen ini cuma mengganti children-nya
// dari satu string polos jadi beberapa <span>, satu di antaranya bisa diberi class `ticker-blink`.
export function TickerLine({ segments }: { segments: TickerSegment[] }) {
  return (
    <>
      {segments.map((seg, i) => (
        <span key={i}>
          {i > 0 && <span style={{ opacity: 0.6 }}>     •     </span>}
          {seg.important ? (
            <span
              className="ticker-blink"
              style={{ background: '#DC2626', color: '#fff', fontWeight: 800, padding: '2px 20px', borderRadius: 999 }}
            >
              PENTING: {seg.text}
            </span>
          ) : (
            seg.text
          )}
        </span>
      ))}
    </>
  );
}
