'use client';

import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { createAuthUser } from '@/lib/create-user';
import type { AppUser } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { UserRole } from '@/lib/types';

export default function PenggunaPage() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('pengurus');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setUsers(snap.docs.map((d) => d.data() as AppUser));
    });
  }, []);

  async function handleAdd() {
    if (!name.trim() || !email.trim() || password.length < 6) {
      toast.error('Lengkapi nama, email, dan password minimal 6 karakter');
      return;
    }
    setSubmitting(true);
    try {
      const { localId } = await createAuthUser(email.trim(), password);
      await setDoc(doc(db, 'users', localId), {
        uid: localId,
        email: email.trim(),
        name: name.trim(),
        role,
        createdAt: Date.now(),
      });
      setName('');
      setEmail('');
      setPassword('');
      setRole('pengurus');
      toast.success('Pengguna ditambahkan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambahkan pengguna');
    } finally {
      setSubmitting(false);
    }
  }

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
        <p className="text-muted-foreground">Kelola akses pengurus masjid ke panel pengumuman.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Pengguna</CardTitle>
          <CardDescription>Pengurus hanya bisa kelola pengumuman/hadits/kas. Admin akses penuh.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Password</Label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pengurus">Pengurus</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={handleAdd} disabled={submitting}>
            {submitting ? 'Menambahkan...' : 'Tambah Pengguna'}
          </Button>
        </CardContent>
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
