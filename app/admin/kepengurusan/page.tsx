'use client';

import { useEffect, useState } from 'react';
import { collection, addDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { PengurusMasjid } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export default function KepengurusanPage() {
  const { user } = useManajemenAuth();
  const [items, setItems] = useState<PengurusMasjid[]>([]);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [order, setOrder] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'pengurusMasjid'), orderBy('order', 'asc'));
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PengurusMasjid));
    });
  }, []);

  async function handleAdd() {
    if (!name.trim() || !role.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'pengurusMasjid'), {
        name: name.trim(),
        role: role.trim(),
        order: parseInt(order, 10) || 0,
        createdBy: user.id.toString(),
        createdAt: Date.now(),
      });
      setName('');
      setRole('');
      setOrder('0');
      toast.success('Pengurus ditambahkan');
    } catch {
      toast.error('Gagal menambahkan pengurus');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'pengurusMasjid', id));
      toast.success('Dihapus');
    } catch {
      toast.error('Gagal menghapus');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold">Kepengurusan Masjid</h1>
        <p className="text-muted-foreground">
          Muncul bergilir di tengah layar TV masjid. Atur "Urutan" biar Ketua tampil di atas, dst (angka
          kecil tampil lebih dulu).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah pengurus</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Nama</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Jabatan</Label>
            <Input placeholder="misal: Ketua DKM" value={role} onChange={(e) => setRole(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Urutan</Label>
            <Input type="number" value={order} onChange={(e) => setOrder(e.target.value)} className="w-24" />
          </div>
          <Button onClick={handleAdd} disabled={submitting || !name.trim() || !role.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada data pengurus.</p>}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="flex items-center gap-3 py-4">
              <div className="flex-1">
                <p className="text-sm font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.role}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}>
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
