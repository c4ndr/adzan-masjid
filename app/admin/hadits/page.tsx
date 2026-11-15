'use client';

import { useEffect, useState } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/lib/auth-context';
import type { Hadits, PrayerName } from '@/lib/types';
import { PRAYER_LABELS } from '@/lib/prayer-times';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const PRAYER_ORDER: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export default function HaditsPage() {
  const { appUser } = useAuth();
  const [items, setItems] = useState<Hadits[]>([]);
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [prayer, setPrayer] = useState<PrayerName>('Fajr');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'hadits'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Hadits));
    });
  }, []);

  async function handleAdd() {
    if (!text.trim() || !appUser) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'hadits'), {
        text: text.trim(),
        source: source.trim(),
        prayer,
        active: true,
        order: Date.now(),
        createdBy: appUser.uid,
        createdAt: Date.now(),
      });
      setText('');
      setSource('');
      toast.success('Hadits ditambahkan');
    } catch {
      toast.error('Gagal menambahkan hadits');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(item: Hadits) {
    try {
      await updateDoc(doc(db, 'hadits', item.id), { active: !item.active });
    } catch {
      toast.error('Gagal mengubah status');
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'hadits', id));
      toast.success('Hadits dihapus');
    } catch {
      toast.error('Gagal menghapus hadits');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold">Hadits</h1>
        <p className="text-muted-foreground">
          Hadits aktif tampil berjalan di TV masjid. Hadits penuh layar setelah adzan dipilih sesuai waktu
          sholatnya masing-masing — isi minimal 1 hadits untuk tiap waktu sholat.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah hadits baru</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            placeholder="Tulis teks hadits..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
          />
          <Input
            placeholder="Sumber (opsional), misal: HR. Bukhari"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
          <div className="space-y-2">
            <Label>Untuk waktu sholat</Label>
            <Select value={prayer} onValueChange={(v) => setPrayer(v as PrayerName)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRAYER_ORDER.map((key) => (
                  <SelectItem key={key} value={key}>
                    {PRAYER_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleAdd} disabled={submitting || !text.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada hadits.</p>}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="flex items-start gap-3 py-4">
              <div className="flex-1">
                <p className="text-xs font-medium text-muted-foreground">{PRAYER_LABELS[item.prayer]}</p>
                <p className="whitespace-pre-wrap text-sm">{item.text}</p>
                {item.source && <p className="mt-1 text-xs text-muted-foreground">{item.source}</p>}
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
