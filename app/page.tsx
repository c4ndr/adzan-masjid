import Link from 'next/link';

// Background upload manual lewat upload.zasaqu.uk (proyek terpisah, bukan folder upload
// adzan-masjid sendiri) -- diminta pemilik 2 Des 2026. URL eksternal, bukan disalin ke sini,
// jadi kalau filenya dihapus/diganti di upload.zasaqu.uk, halaman ini ikut kehilangan gambar.
const BACKGROUND_URL =
  'https://upload.zasaqu.uk/uploads/20261202-101816-a66c79__pngtree-elegant-islamic-background-with-mosque-silhouettes-and-ornamental-frames.jpg';

export default function Home() {
  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center gap-4"
      style={{
        backgroundImage: `url(${BACKGROUND_URL})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.45)' }} />
      {/* Skala teks 130% dari semula (2 Des 2026), lalu ditambah 100% lagi (2x lipat dari
          130% itu) atas permintaan pemilik -- h1 awalnya text-3xl (1.875rem) -> 2.4375rem ->
          4.875rem, teks tombol awalnya 1rem (bawaan) -> 1.3rem -> 2.6rem. */}
      <h1 className="relative font-semibold text-white drop-shadow" style={{ fontSize: '4.875rem' }}>
        Adzan Masjid
      </h1>
      <div className="relative flex gap-3" style={{ fontSize: '2.6rem' }}>
        <Link href="/manajemen" className="rounded-md bg-white px-4 py-2 text-black">
          Manajemen Masjid
        </Link>
        <Link href="/display" className="rounded-md border border-white px-4 py-2 text-white">
          Tampilan TV
        </Link>
      </div>
    </div>
  );
}
