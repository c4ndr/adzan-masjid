'use client';

import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';

export default function AdminDashboard() {
  const { user, memberships } = useManajemenAuth();
  const role = (memberships.find((m) => m.role === 'chair') ?? memberships[0])?.role;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Selamat datang, {user?.name}</h1>
        <p className="text-muted-foreground">Kelola tampilan TV masjid dari sini.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/admin/pengumuman">
          <Card className="hover:border-primary transition-colors">
            <CardHeader>
              <CardTitle>Pengumuman</CardTitle>
              <CardDescription>Buat dan atur pengumuman yang tampil di TV</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/display" target="_blank">
          <Card className="hover:border-primary transition-colors">
            <CardHeader>
              <CardTitle>Lihat Tampilan TV</CardTitle>
              <CardDescription>Buka halaman display seperti yang tampil di TV</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        {role === 'chair' && (
          <>
            <Link href="/admin/tampilan">
              <Card className="hover:border-primary transition-colors">
                <CardHeader>
                  <CardTitle>Tampilan</CardTitle>
                  <CardDescription>Atur background, logo, dan gaya jam</CardDescription>
                </CardHeader>
              </Card>
            </Link>
            <Link href="/admin/masjid">
              <Card className="hover:border-primary transition-colors">
                <CardHeader>
                  <CardTitle>Data Masjid</CardTitle>
                  <CardDescription>Lokasi dan metode perhitungan waktu sholat</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
