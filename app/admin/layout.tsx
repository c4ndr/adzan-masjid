'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ManajemenAuthProvider, useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Megaphone, Image as ImageIcon, MapPin, Users, LayoutDashboard, LogOut, BookOpen, Wallet, UserCheck, Images, Landmark, CalendarClock, Paintbrush, Folder, Smartphone, Volume2 } from 'lucide-react';

// Fase 1 migrasi "satu login" (lihat ~/.claude/plans/melodic-puzzling-teacup.md):
// gerbang halaman ini sekarang pakai SESI MYSQL yang sama dengan /manajemen (bukan
// Firebase Auth lagi) — tapi halaman-halaman di bawahnya (hadits, kas, dst) MASIH baca/tulis
// Firestore seperti biasa, belum dipindah (itu Fase 2-4). Pemetaan peran lama->baru:
// 'admin' -> 'chair', 'pengurus' -> 'secretary' (disetujui pemilik 25 Nov 2026).
const NAV = [
  { href: '/admin', label: 'Ringkasan', icon: LayoutDashboard, roles: ['chair', 'secretary'] },
  { href: '/admin/pengumuman', label: 'Pengumuman', icon: Megaphone, roles: ['chair', 'secretary'] },
  { href: '/admin/hadits', label: 'Hadits', icon: BookOpen, roles: ['chair', 'secretary'] },
  { href: '/admin/kas', label: 'Kas Masjid', icon: Wallet, roles: ['chair', 'secretary'] },
  { href: '/admin/jumat', label: 'Petugas Jumat', icon: UserCheck, roles: ['chair', 'secretary'] },
  { href: '/admin/kajian', label: 'Jadwal Kajian', icon: CalendarClock, roles: ['chair', 'secretary'] },
  { href: '/admin/slide', label: 'Slide', icon: Images, roles: ['chair', 'secretary'] },
  { href: '/admin/background', label: 'Background', icon: Paintbrush, roles: ['chair', 'secretary'] },
  { href: '/admin/files', label: 'File', icon: Folder, roles: ['chair'] },
  { href: '/admin/apk', label: 'Download APK', icon: Smartphone, roles: ['chair'] },
  { href: '/admin/tampilan', label: 'Tampilan', icon: ImageIcon, roles: ['chair'] },
  { href: '/admin/suara', label: 'Suara', icon: Volume2, roles: ['chair'] },
  { href: '/admin/masjid', label: 'Data Masjid', icon: MapPin, roles: ['chair'] },
  { href: '/admin/kepengurusan', label: 'Kepengurusan', icon: Landmark, roles: ['chair'] },
  { href: '/admin/pengguna', label: 'Pengguna', icon: Users, roles: ['chair'] },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { user, memberships, loading, logout } = useManajemenAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/manajemen/login');
  }, [loading, user, router]);

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Memuat...</div>;
  }

  if (!user) return null;

  const membership = memberships.find((m) => m.role === 'chair') ?? memberships[0];

  if (!membership) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
        <p className="text-muted-foreground">
          Akun ini belum terhubung ke masjid mana pun. Hubungi Ketua untuk didaftarkan.
        </p>
        <Button variant="outline" onClick={() => logout().then(() => router.replace('/manajemen/login'))}>
          Keluar
        </Button>
      </div>
    );
  }

  const visibleNav = NAV.filter((item) => item.roles.includes(membership.role));

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 border-r bg-card p-4 flex flex-col">
        <div className="mb-6 px-2">
          <p className="font-semibold">Adzan Masjid</p>
          <p className="text-xs text-muted-foreground">{user.name} &middot; {membership.role}</p>
        </div>
        <nav className="flex-1 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
                  active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                }`}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <Button
          variant="ghost"
          className="justify-start gap-2"
          onClick={() => logout().then(() => router.replace('/manajemen/login'))}
        >
          <LogOut className="size-4" />
          Keluar
        </Button>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ManajemenAuthProvider>
      <Shell>{children}</Shell>
    </ManajemenAuthProvider>
  );
}
