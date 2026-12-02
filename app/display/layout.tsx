import type { Viewport } from 'next';

// Khusus /display: paksa viewport 1920 CSS px (bukan "device-width") supaya TV/STB dengan
// devicePixelRatio yang salah lapor (misal density di-set seolah HP, padahal panel 1920x1080)
// tidak merender kanvas 1920x1080 jadi cuma separuh layar. Halaman lain (mis. /manajemen di HP)
// tidak terpengaruh karena ini cuma berlaku di route /display.
export const viewport: Viewport = {
  width: 1920,
  initialScale: 1,
  userScalable: false,
};

export default function DisplayLayout({ children }: LayoutProps<'/display'>) {
  return (
    <>
      {/* Dua masalah di WebView TV lama ini:
          1) Reset "margin:0" bawaan Tailwind preflight ada di dalam @layer (CSS modern) yang
             tidak diproses engine ini, jadi margin UA default 8px di <body> tetap kepakai --
             bikin body jadi 1904px bukan 1920px (16px = 8px kiri + 8px kanan), kanvas 1920x1080
             jadi kepotong beberapa piksel di tepi. Ditulis di sini tanpa @layer supaya pasti kepakai.
          2) Scrollbar -- disembunyikan karena TV tidak pernah perlu scroll apa pun.
          Style tag ini otomatis ikut lepas kalau pindah dari /display, jadi tidak bocor ke halaman lain. */}
      <style>{`
        html, body {
          margin: 0;
          padding: 0;
          overflow: hidden !important;
          overscroll-behavior: none;
        }
        html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; width: 0; height: 0; }
      `}</style>
      {children}
    </>
  );
}
