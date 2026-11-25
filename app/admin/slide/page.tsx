'use client';

import { useEffect, useState } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { Slide, SlideMediaType } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FilePicker } from '@/components/file-picker';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

function guessMediaType(url: string): SlideMediaType {
  return /\.(mp4|webm|mov|mkv)$/i.test(url) ? 'video' : 'image';
}

export default function SlidePage() {
  const { user } = useManajemenAuth();
  const [items, setItems] = useState<Slide[]>([]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<SlideMediaType>('image');
  const [label, setLabel] = useState('');
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('20:00');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'slides'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setItems(
        snap.docs.map((d) => {
          const data = d.data() as Partial<Slide> & { imageUrl?: string };
          return {
            id: d.id,
            ...data,
            mediaUrl: data.mediaUrl ?? data.imageUrl ?? '',
            mediaType: data.mediaType ?? 'image',
            scheduleEnabled: data.scheduleEnabled ?? false,
            startTime: data.startTime || '18:00',
            endTime: data.endTime || '20:00',
          } as Slide;
        })
      );
    });
  }, []);

  function pickMedia(url: string) {
    setMediaUrl(url);
    setMediaType(guessMediaType(url));
  }

  async function handleAdd() {
    if (!mediaUrl.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'slides'), {
        mediaUrl: mediaUrl.trim(),
        mediaType,
        label: label.trim(),
        active: true,
        order: Date.now(),
        createdBy: user.id.toString(),
        createdAt: Date.now(),
        scheduleEnabled,
        startTime,
        endTime,
      });
      setMediaUrl('');
      setMediaType('image');
      setLabel('');
      setScheduleEnabled(false);
      setStartTime('18:00');
      setEndTime('20:00');
      toast.success('Slide ditambahkan');
    } catch {
      toast.error('Gagal menambahkan slide');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(item: Slide) {
    try {
      await updateDoc(doc(db, 'slides', item.id), { active: !item.active });
    } catch {
      toast.error('Gagal mengubah status');
    }
  }

  async function updateSchedule(item: Slide, patch: Partial<Pick<Slide, 'scheduleEnabled' | 'startTime' | 'endTime'>>) {
    try {
      await updateDoc(doc(db, 'slides', item.id), patch);
    } catch {
      toast.error('Gagal mengubah jam tayang');
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'slides', id));
      toast.success('Slide dihapus');
    } catch {
      toast.error('Gagal menghapus slide');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold">Slide</h1>
        <p className="text-muted-foreground">
          Poster, iklan, atau video — slide aktif muncul bergilir di tengah layar TV masjid, menggantikan
          background. Jam dan jadwal sholat di atas &amp; bawah tetap terlihat, tidak tertutup slide.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah slide baru</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Pilih gambar atau video dari folder upload khusus masjid ini, atau upload baru. Video akan diputar
            otomatis tanpa suara selama giliran tampil.
          </p>
          {mediaUrl &&
            (mediaType === 'video' ? (
              <video src={mediaUrl} muted controls className="h-32 w-full rounded-md object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt="Preview" className="h-32 w-full rounded-md object-cover" />
            ))}
          <div className="flex gap-2">
            <FilePicker accept="image/*" fileType="image" label="Pilih gambar" onSelect={pickMedia} />
            <FilePicker accept="video/*" fileType="video" label="Pilih video" onSelect={pickMedia} />
          </div>
          <Input
            placeholder="Label (opsional), misal: QRIS Donasi Pembangunan"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />

          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <Label>Atur jam tayang manual</Label>
              <Switch checked={scheduleEnabled} onCheckedChange={setScheduleEnabled} />
            </div>
            {scheduleEnabled ? (
              <div className="flex items-center gap-2">
                <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-32" />
                <span className="text-sm text-muted-foreground">sampai</span>
                <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-32" />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Tidak diatur — slide tampil kapan saja selama aktif.</p>
            )}
          </div>

          <Button onClick={handleAdd} disabled={submitting || !mediaUrl.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada slide.</p>}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="space-y-3 py-4">
              <div className="flex items-center gap-3">
                {item.mediaType === 'video' ? (
                  <video src={item.mediaUrl} muted className="h-16 w-28 shrink-0 rounded-md object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.mediaUrl}
                    alt={item.label || 'Slide'}
                    className="h-16 w-28 shrink-0 rounded-md object-cover"
                  />
                )}
                <div className="flex-1">
                  <p className="text-sm">{item.label || <span className="text-muted-foreground">(tanpa label)</span>}</p>
                  <p className="text-xs text-muted-foreground">{item.mediaType === 'video' ? 'Video' : 'Gambar'}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Switch checked={item.active} onCheckedChange={() => toggleActive(item)} />
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-3 border-t pt-3">
                <Label className="shrink-0 text-xs">Jam tayang manual</Label>
                <Switch
                  checked={item.scheduleEnabled}
                  onCheckedChange={(v) => updateSchedule(item, { scheduleEnabled: v })}
                />
                {item.scheduleEnabled ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={item.startTime}
                      onChange={(e) => updateSchedule(item, { startTime: e.target.value })}
                      className="w-32"
                    />
                    <span className="text-xs text-muted-foreground">sampai</span>
                    <Input
                      type="time"
                      value={item.endTime}
                      onChange={(e) => updateSchedule(item, { endTime: e.target.value })}
                      className="w-32"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Tampil kapan saja selama aktif</p>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
