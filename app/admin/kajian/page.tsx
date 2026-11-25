'use client';

import { useEffect, useState } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { JadwalKajian, DayOfWeek } from '@/lib/types';
import { DAYS_OF_WEEK } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export default function KajianPage() {
  const { user } = useManajemenAuth();
  const [items, setItems] = useState<JadwalKajian[]>([]);
  const [name, setName] = useState('');
  const [teacher, setTeacher] = useState('');
  const [day, setDay] = useState<DayOfWeek>('Ahad');
  const [time, setTime] = useState('');
  const [place, setPlace] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'jadwalKajian'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as JadwalKajian);
      all.sort((a, b) => DAYS_OF_WEEK.indexOf(a.day) - DAYS_OF_WEEK.indexOf(b.day));
      setItems(all);
    });
  }, []);

  async function handleAdd() {
    if (!name.trim() || !time.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'jadwalKajian'), {
        name: name.trim(),
        teacher: teacher.trim(),
        day,
        time: time.trim(),
        place: place.trim(),
        active: true,
        createdBy: user.id.toString(),
        createdAt: Date.now(),
      });
      setName('');
      setTeacher('');
      setTime('');
      setPlace('');
      toast.success('Jadwal kajian ditambahkan');
    } catch {
      toast.error('Gagal menambahkan jadwal kajian');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(item: JadwalKajian) {
    try {
      await updateDoc(doc(db, 'jadwalKajian', item.id), { active: !item.active });
    } catch {
      toast.error('Gagal mengubah status');
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'jadwalKajian', id));
      toast.success('Dihapus');
    } catch {
      toast.error('Gagal menghapus');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold">Jadwal Kajian</h1>
        <p className="text-muted-foreground">
          Jadwal kajian rutin mingguan. Yang aktif muncul bergilir di tengah layar TV masjid.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah jadwal kajian</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Nama Kajian</Label>
            <Input placeholder="misal: Kajian Subuh" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Pengisi / Ustadz</Label>
            <Input value={teacher} onChange={(e) => setTeacher(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Hari</Label>
              <Select value={day} onValueChange={(v) => setDay(v as DayOfWeek)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAYS_OF_WEEK.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Waktu</Label>
              <Input placeholder="misal: Ba'da Subuh / 05.30" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Tempat (opsional)</Label>
            <Input value={place} onChange={(e) => setPlace(e.target.value)} />
          </div>
          <Button onClick={handleAdd} disabled={submitting || !name.trim() || !time.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada jadwal kajian.</p>}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="flex items-center gap-3 py-4">
              <div className="flex-1">
                <p className="text-sm font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">
                  {item.day} &middot; {item.time}
                  {item.teacher && <> &middot; {item.teacher}</>}
                  {item.place && <> &middot; {item.place}</>}
                </p>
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
