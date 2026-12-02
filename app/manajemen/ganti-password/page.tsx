'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

export default function GantiPasswordPage() {
  const { user, refresh } = useManajemenAuth();
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirm) {
      toast.error('Password baru dan konfirmasi tidak sama');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengganti password');
      toast.success('Password berhasil diganti');
      // Sesi saat ini TIDAK dicabut server (lihat change-password/route.ts) -- cukup refresh
      // state user (supaya mustResetPassword jadi false, tidak dipantul balik ke sini oleh
      // layout.tsx) lalu lanjut ke dashboard, tanpa perlu masuk ulang.
      await refresh();
      router.replace('/manajemen');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengganti password');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-sm space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Ganti Password</h1>
        <p style={{ color: '#5B635C' }}>Akun: {user?.email}</p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader>
          <CardTitle className="text-base">
            {user?.mustResetPassword ? 'Wajib ganti password' : 'Ganti password'}
          </CardTitle>
          {user?.mustResetPassword && (
            <CardDescription>
              Password akun ini baru saja direset ke password bawaan oleh Ketua — ganti dulu dengan
              password baru sebelum lanjut memakai panel ini.
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Password sekarang</Label>
              <Input
                id="currentPassword"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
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
              <Label htmlFor="confirm">Ulangi password baru</Label>
              <Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full" style={{ background: '#14532D' }} disabled={submitting}>
              {submitting ? 'Memproses...' : 'Simpan password baru'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
