'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Users, Landmark, LogOut, Wallet, LayoutDashboard, FileText, Target, Boxes, CalendarDays, Tv, Megaphone, Folder, Smartphone } from 'lucide-react';
import { ManajemenAuthProvider, useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';

const plusJakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'] });

// Fase 5 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md): "File" & "Download APK"
// pindahan dari Panel Admin lama (sekarang dihapus total) — satu-satunya sistem tersisa.
const NAV = [
  { href: '/manajemen', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/manajemen/keuangan', label: 'Keuangan & Pos Dana', icon: Wallet },
  { href: '/manajemen/program', label: 'Program & Anggaran', icon: Target },
  { href: '/manajemen/aset', label: 'Aset & Inventaris', icon: Boxes },
  { href: '/manajemen/jadwal', label: 'Jadwal Petugas', icon: CalendarDays },
  { href: '/manajemen/tampilan', label: 'Tampilan TV', icon: Tv },
  { href: '/manajemen/konten', label: 'Konten TV', icon: Megaphone },
  { href: '/manajemen/laporan', label: 'Laporan', icon: FileText },
  { href: '/manajemen/files', label: 'File', icon: Folder },
  { href: '/manajemen/apk', label: 'Download APK', icon: Smartphone },
  { href: '/manajemen/pengurus', label: 'Pengurus & Akses', icon: Users },
  { href: '/manajemen/pengaturan', label: 'Pengaturan Masjid', icon: Landmark },
];

const PUBLIC_PATHS = ['/manajemen/login', '/manajemen/reset-password'];

function Shell({ children }: { children: React.ReactNode }) {
  const { user, memberships, loading, logout } = useManajemenAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (!loading && !user && !isPublic) router.replace('/manajemen/login');
  }, [loading, user, isPublic, router]);

  if (isPublic) return <>{children}</>;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: '#F6F5EF', color: '#5B635C' }}>
        Memuat...
      </div>
    );
  }

  if (!user) return null;

  const chairMosque = memberships.find((m) => m.role === 'chair') ?? memberships[0];

  return (
    <div className="flex min-h-screen flex-col sm:flex-row" style={{ background: '#F6F5EF', color: '#1A1D1A' }}>
      <aside
        className="flex w-full shrink-0 flex-row items-center justify-between gap-2 p-4 sm:w-60 sm:flex-col sm:items-stretch sm:justify-start"
        style={{ background: '#0F3D24' }}
      >
        <div className="px-2 text-white">
          <p className="font-semibold">ZasaQu Masjid</p>
          <p className="text-xs text-white/60">{chairMosque?.mosqueName ?? '-'}</p>
        </div>
        <nav className="flex flex-row gap-1 sm:mt-6 sm:flex-1 sm:flex-col">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || (item.href !== '/manajemen' && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-white/80 hover:bg-white/10"
                style={active ? { background: '#14532D', color: '#FFFFFF' } : undefined}
              >
                <Icon className="size-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <Button
          variant="ghost"
          className="gap-2 text-white/80 hover:bg-white/10 hover:text-white"
          onClick={() => logout().then(() => router.replace('/manajemen/login'))}
        >
          <LogOut className="size-4" />
          <span className="hidden sm:inline">Keluar</span>
        </Button>
      </aside>
      <main className="flex-1 p-4 sm:p-8">{children}</main>
    </div>
  );
}

export default function ManajemenLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={plusJakarta.className}>
      <ManajemenAuthProvider>
        <Suspense fallback={null}>
          <Shell>{children}</Shell>
        </Suspense>
      </ManajemenAuthProvider>
    </div>
  );
}
