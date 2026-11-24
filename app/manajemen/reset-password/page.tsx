'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirm) {
      toast.error('Password dan konfirmasi tidak sama');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengatur password');
      setDone(true);
      toast.success('Password berhasil diatur, silakan masuk');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengatur password');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4" style={{ background: '#F6F5EF' }}>
      <Card className="w-full max-w-sm" style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader>
          <CardTitle style={{ color: '#14532D' }}>Atur Password</CardTitle>
          <CardDescription>
            {token ? 'Buat password baru untuk akun ZasaQu Masjid-mu.' : 'Tautan tidak valid — token tidak ditemukan.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {done ? (
            <Button className="w-full" style={{ background: '#14532D' }} onClick={() => router.replace('/manajemen/login')}>
              Ke halaman masuk
            </Button>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newPassword">Password baru</Label>
                <Input
                  id="newPassword"
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <p className="text-xs" style={{ color: '#5B635C' }}>Minimal 8 karakter.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">Ulangi password</Label>
                <Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" style={{ background: '#14532D' }} disabled={submitting || !token}>
                {submitting ? 'Memproses...' : 'Simpan password'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
