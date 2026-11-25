'use client';

import { useEffect, useState } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { ContentCategory, Hadits, PrayerName } from '@/lib/types';
import { CONTENT_CATEGORY_LABELS, CONTENT_CATEGORY_ORDER } from '@/lib/types';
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
  const { user } = useManajemenAuth();
  const [items, setItems] = useState<Hadits[]>([]);
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [prayer, setPrayer] = useState<PrayerName>('Fajr');
  const [category, setCategory] = useState<ContentCategory>('hadits');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'hadits'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setItems(
        snap.docs.map((d) => {
          const data = d.data() as Partial<Hadits>;
          return { id: d.id, ...data, category: data.category ?? 'hadits' } as Hadits;
        })
      );
    });
  }, []);

  async function handleAdd() {
    if (!text.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'hadits'), {
        text: text.trim(),
        source: source.trim(),
        prayer,
        category,
        active: true,
        order: Date.now(),
        createdBy: user.id.toString(),
        createdAt: Date.now(),
      });
      setText('');
      setSource('');
      toast.success('Konten ditambahkan');
    } catch {
      toast.error('Gagal menambahkan konten');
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
          Konten aktif tampil berjalan di kartu TV masjid, label kartu otomatis ikut kategori yang sedang
          tampil (Hadits/Doa/Niat/Pengumuman). Hadits penuh layar setelah adzan dipilih sesuai waktu sholatnya
          masing-masing — isi minimal 1 hadits untuk tiap waktu sholat.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah konten baru</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Kategori</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as ContentCategory)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTENT_CATEGORY_ORDER.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CONTENT_CATEGORY_LABELS[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Textarea
            placeholder="Tulis teksnya..."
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
            <Label>Untuk waktu sholat (khusus hadits penuh layar setelah adzan)</Label>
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
        {items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada konten.</p>}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="flex items-start gap-3 py-4">
              <div className="flex-1">
                <p className="text-xs font-medium text-muted-foreground">
                  {CONTENT_CATEGORY_LABELS[item.category]} &middot; {PRAYER_LABELS[item.prayer]}
                </p>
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
