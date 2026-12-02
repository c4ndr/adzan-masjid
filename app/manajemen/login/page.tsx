'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

export default function ManajemenLoginPage() {
  const { login } = useManajemenAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email, password);
      // "next" diisi Shell (app/manajemen/layout.tsx) waktu nendang ke sini karena belum login —
      // dibatasi harus diawali "/manajemen/" supaya tidak bisa dipakai redirect ke situs lain.
      // Default ke dashboard (bukan Pengurus & Akses) kalau tidak ada "next" spesifik.
      const next = searchParams.get('next');
      router.replace(next && next.startsWith('/manajemen/') ? next : '/manajemen');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal masuk');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4" style={{ background: '#F6F5EF' }}>
      <Card className="w-full max-w-sm" style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader>
          <CardTitle style={{ color: '#14532D' }}>Masuk — ZasaQu Masjid</CardTitle>
          <CardDescription>Panel manajemen masjid</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" style={{ background: '#14532D' }} disabled={submitting}>
              {submitting ? 'Memproses...' : 'Masuk'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
