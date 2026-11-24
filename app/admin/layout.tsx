'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Megaphone, Image as ImageIcon, MapPin, Users, LayoutDashboard, LogOut, BookOpen, Wallet, UserCheck, Images, Landmark, CalendarClock, Paintbrush, Folder, Smartphone, Volume2 } from 'lucide-react';

const NAV = [
  { href: '/admin', label: 'Ringkasan', icon: LayoutDashboard, roles: ['admin', 'pengurus'] },
  { href: '/admin/pengumuman', label: 'Pengumuman', icon: Megaphone, roles: ['admin', 'pengurus'] },
  { href: '/admin/hadits', label: 'Hadits', icon: BookOpen, roles: ['admin', 'pengurus'] },
  { href: '/admin/kas', label: 'Kas Masjid', icon: Wallet, roles: ['admin', 'pengurus'] },
  { href: '/admin/jumat', label: 'Petugas Jumat', icon: UserCheck, roles: ['admin', 'pengurus'] },
  { href: '/admin/kajian', label: 'Jadwal Kajian', icon: CalendarClock, roles: ['admin', 'pengurus'] },
  { href: '/admin/slide', label: 'Slide', icon: Images, roles: ['admin', 'pengurus'] },
  { href: '/admin/background', label: 'Background', icon: Paintbrush, roles: ['admin', 'pengurus'] },
  { href: '/admin/files', label: 'File', icon: Folder, roles: ['admin'] },
  { href: '/admin/apk', label: 'Download APK', icon: Smartphone, roles: ['admin'] },
  { href: '/admin/tampilan', label: 'Tampilan', icon: ImageIcon, roles: ['admin'] },
  { href: '/admin/suara', label: 'Suara', icon: Volume2, roles: ['admin'] },
  { href: '/admin/masjid', label: 'Data Masjid', icon: MapPin, roles: ['admin'] },
  { href: '/admin/kepengurusan', label: 'Kepengurusan', icon: Landmark, roles: ['admin'] },
  { href: '/admin/pengguna', label: 'Pengguna', icon: Users, roles: ['admin'] },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { firebaseUser, appUser, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    if (loading || isLoginPage) return;
    if (!firebaseUser) router.replace('/admin/login');
  }, [loading, firebaseUser, isLoginPage, router]);

  if (isLoginPage) return <>{children}</>;

  if (loading || !firebaseUser) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Memuat...</div>;
  }

  if (!appUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
        <p className="text-muted-foreground">
          Akun ini belum diberi akses. Hubungi admin untuk didaftarkan.
        </p>
        <Button variant="outline" onClick={() => logout()}>
          Keluar
        </Button>
      </div>
    );
  }

  const visibleNav = NAV.filter((item) => item.roles.includes(appUser.role));

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 border-r bg-card p-4 flex flex-col">
        <div className="mb-6 px-2">
          <p className="font-semibold">Adzan Masjid</p>
          <p className="text-xs text-muted-foreground">{appUser.name} &middot; {appUser.role}</p>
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
        <Button variant="ghost" className="justify-start gap-2" onClick={() => logout()}>
          <LogOut className="size-4" />
          Keluar
        </Button>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
