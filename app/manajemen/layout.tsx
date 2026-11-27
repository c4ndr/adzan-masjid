'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus_Jakarta_Sans } from 'next/font/google';
import {
  Users,
  Landmark,
  LogOut,
  Wallet,
  LayoutDashboard,
  FileText,
  Target,
  Boxes,
  CalendarDays,
  Tv,
  Megaphone,
  Folder,
  Smartphone,
  Network,
  Settings,
  ChevronDown,
  KeyRound,
  type LucideIcon,
} from 'lucide-react';
import { ManajemenAuthProvider, useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';

const plusJakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'] });

interface NavLeaf {
  href: string;
  label: string;
  icon: LucideIcon;
}

// 27 Nov 2026: sebelumnya 12 menu rata (flat) bikin sidebar padat — dikelompokkan jadi beberapa
// grup supaya lebih gampang dioperasikan. "Kepengurusan Masjid" (struktur TV) sengaja jadi menu
// sendiri, dipisah dari "Konten TV" dan dari "Pengurus & Akses" (login panel, beda konsep).
const NAV_GROUPS: { label: string | null; icon?: LucideIcon; items: NavLeaf[] }[] = [
  {
    label: null,
    items: [
      { href: '/manajemen', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/manajemen/ganti-password', label: 'Ganti Password', icon: KeyRound },
    ],
  },
  {
    label: 'Keuangan',
    icon: Wallet,
    items: [
      { href: '/manajemen/keuangan', label: 'Keuangan & Pos Dana', icon: Wallet },
      { href: '/manajemen/program', label: 'Program & Anggaran', icon: Target },
      { href: '/manajemen/aset', label: 'Aset & Inventaris', icon: Boxes },
      { href: '/manajemen/laporan', label: 'Laporan', icon: FileText },
    ],
  },
  {
    label: 'Tampilan TV',
    icon: Tv,
    items: [
      { href: '/manajemen/tampilan', label: 'Tampilan TV', icon: Tv },
      { href: '/manajemen/konten', label: 'Konten TV', icon: Megaphone },
      { href: '/manajemen/kepengurusan', label: 'Kepengurusan Masjid', icon: Network },
    ],
  },
  {
    label: 'Jadwal & Pengurus',
    icon: CalendarDays,
    items: [
      { href: '/manajemen/jadwal', label: 'Jadwal Petugas', icon: CalendarDays },
      { href: '/manajemen/pengurus', label: 'Pengurus & Akses', icon: Users },
    ],
  },
  {
    label: 'Sistem',
    icon: Settings,
    items: [
      { href: '/manajemen/files', label: 'File', icon: Folder },
      { href: '/manajemen/apk', label: 'Download APK', icon: Smartphone },
      { href: '/manajemen/pengaturan', label: 'Pengaturan Masjid', icon: Landmark },
    ],
  },
];

const PUBLIC_PATHS = ['/manajemen/login'];
// Boleh diakses meski mustResetPassword true -- supaya user yang dipaksa ganti password
// masih bisa sampai ke halamannya sendiri, dan supaya ganti password sama sekali tidak
// butuh izin aksi khusus (semua peran boleh ganti password sendiri).
const RESET_PASSWORD_EXEMPT_PATH = '/manajemen/ganti-password';

function NavLink({ item, active }: { item: NavLeaf; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-white/80 hover:bg-white/10"
      style={active ? { background: '#14532D', color: '#FFFFFF' } : undefined}
    >
      <Icon className="size-4" />
      <span className="hidden sm:inline">{item.label}</span>
    </Link>
  );
}

// Grup tanpa label (Dashboard) dirender rata seperti sebelumnya. Grup berlabel bisa dilipat —
// cuma di layar sm+ (desktop): di layar HP (nav jadi baris ikon mendatar) header grup
// disembunyikan supaya semua ikon tetap rata & gampang dijangkau, tidak ikut collapse.
function NavGroup({
  group,
  isActive,
}: {
  group: { label: string | null; icon?: LucideIcon; items: NavLeaf[] };
  isActive: (href: string) => boolean;
}) {
  const hasActiveChild = group.items.some((item) => isActive(item.href));
  const [openedByUser, setOpenedByUser] = useState<boolean | null>(null);
  const open = openedByUser ?? true;

  if (!group.label) {
    return (
      <>
        {group.items.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item.href)} />
        ))}
      </>
    );
  }

  const GroupIcon = group.icon;

  return (
    <div className="contents sm:block">
      <button
        type="button"
        onClick={() => setOpenedByUser(!open)}
        className="hidden w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-white/50 hover:bg-white/5 sm:mt-3 sm:flex"
      >
        {GroupIcon && <GroupIcon className="size-3.5" />}
        <span className="flex-1">{group.label}</span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {group.items.map((item) => (
        <div key={item.href} className={open || hasActiveChild ? 'contents' : 'contents sm:hidden'}>
          <NavLink item={item} active={isActive(item.href)} />
        </div>
      ))}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, memberships, loading, logout } = useManajemenAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isPublic = PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (loading || user || isPublic) return;
    // Simpan tujuan awal (termasuk query string, mis. ?pairCode=XXXXXX dari scan QR pairing TV)
    // supaya tidak hilang lewat redirect login — tanpa ini, scan QR pas belum login akan
    // kebuang ke dashboard polos setelah masuk, kode paircode-nya hilang begitu saja.
    const query = searchParams.toString();
    const next = query ? `${pathname}?${query}` : pathname;
    router.replace(`/manajemen/login?next=${encodeURIComponent(next)}`);
  }, [loading, user, isPublic, pathname, searchParams, router]);

  // Password baru saja direset ke password bawaan oleh Ketua (lihat /manajemen/pengurus) --
  // paksa ganti dulu sebelum bisa pakai halaman lain mana pun, supaya password bawaan yang
  // sama tidak terus-terusan dipakai.
  useEffect(() => {
    if (loading || !user?.mustResetPassword || isPublic || pathname === RESET_PASSWORD_EXEMPT_PATH) return;
    router.replace(RESET_PASSWORD_EXEMPT_PATH);
  }, [loading, user, isPublic, pathname, router]);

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
  const isActive = (href: string) => pathname === href || (href !== '/manajemen' && pathname.startsWith(`${href}/`));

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
        <nav className="flex flex-row flex-wrap gap-1 sm:mt-6 sm:flex-1 sm:flex-col sm:flex-nowrap">
          {NAV_GROUPS.map((group, groupIndex) => (
            <NavGroup key={group.label ?? `group-${groupIndex}`} group={group} isActive={isActive} />
          ))}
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
