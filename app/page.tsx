import Link from 'next/link';

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">Adzan Masjid</h1>
      <div className="flex gap-3">
        <Link href="/manajemen" className="rounded-md bg-black px-4 py-2 text-white">
          Manajemen Masjid
        </Link>
        <Link href="/display" className="rounded-md border px-4 py-2">
          Tampilan TV
        </Link>
      </div>
    </div>
  );
}
