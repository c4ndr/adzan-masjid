'use client';

import { useEffect, useState } from 'react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { Announcement } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export default function PengumumanPage() {
  const { user } = useManajemenAuth();
  const [items, setItems] = useState<Announcement[]>([]);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Announcement));
    });
  }, []);

  async function handleAdd() {
    if (!text.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        text: text.trim(),
        active: true,
        startAt: null,
        endAt: null,
        order: Date.now(),
        createdBy: user.id.toString(),
        createdAt: Date.now(),
      });
      setText('');
      toast.success('Pengumuman ditambahkan');
    } catch {
      toast.error('Gagal menambahkan pengumuman');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(item: Announcement) {
    try {
      await updateDoc(doc(db, 'announcements', item.id), { active: !item.active });
    } catch {
      toast.error('Gagal mengubah status');
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      toast.success('Pengumuman dihapus');
    } catch {
      toast.error('Gagal menghapus pengumuman');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold">Pengumuman</h1>
        <p className="text-muted-foreground">Pengumuman aktif tampil bergilir di TV masjid.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah pengumuman baru</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            placeholder="Tulis pengumuman..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
          />
          <Button onClick={handleAdd} disabled={submitting || !text.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada pengumuman.</p>
        )}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="flex items-start gap-3 py-4">
              <div className="flex-1">
                <p className="whitespace-pre-wrap text-sm">{item.text}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Switch checked={item.active} onCheckedChange={() => toggleActive(item)} />
                <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
