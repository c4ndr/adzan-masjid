'use client';

import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AppUser } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export default function PenggunaPage() {
  const [users, setUsers] = useState<AppUser[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setUsers(snap.docs.map((d) => d.data() as AppUser));
    });
  }, []);

  async function handleRevoke(uid: string) {
    try {
      await deleteDoc(doc(db, 'users', uid));
      toast.success('Akses dicabut');
    } catch {
      toast.error('Gagal mencabut akses');
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Pengguna</h1>
        <p className="text-muted-foreground">Daftar akun lama (Firebase) — tinggal bisa dicabut, sudah tidak bisa ditambah di sini.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah pengguna baru pindah ke Manajemen Masjid</CardTitle>
          <CardDescription>
            Sejak login disatukan, pengurus baru ditambahkan lewat{' '}
            <a href="/manajemen/pengurus" className="underline">Manajemen Masjid &rarr; Pengurus &amp; Akses</a>{' '}
            — bukan di sini lagi. Akun yang dibuat di sini tidak akan bisa login (sistem login lama sudah pensiun).
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="space-y-2">
        {users.map((u) => (
          <Card key={u.uid}>
            <CardContent className="flex items-center justify-between py-3">
              <div>
                <p className="font-medium">{u.name}</p>
                <p className="text-sm text-muted-foreground">{u.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role}</Badge>
                {u.role !== 'admin' && (
                  <Button variant="ghost" size="icon" onClick={() => handleRevoke(u.uid)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
