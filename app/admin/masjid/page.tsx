'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { MosqueConfig } from '@/lib/types';
import { CALC_METHODS, DEFAULT_CALC_METHOD } from '@/lib/calc-methods';
import { DEFAULT_IQOMAH_DELAYS, PRAYER_LABELS } from '@/lib/prayer-times';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FilePicker } from '@/components/file-picker';
import { toast } from 'sonner';

const EMPTY: MosqueConfig = {
  name: '',
  address: '',
  latitude: 0,
  longitude: 0,
  calcMethod: DEFAULT_CALC_METHOD,
  iqomahDelays: DEFAULT_IQOMAH_DELAYS,
  logoUrl: '',
};

const IQOMAH_ORDER: (keyof typeof PRAYER_LABELS)[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export default function MasjidPage() {
  const [form, setForm] = useState<MosqueConfig>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'mosque', 'config')).then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<MosqueConfig>;
        setForm({ ...EMPTY, ...data, iqomahDelays: { ...DEFAULT_IQOMAH_DELAYS, ...data.iqomahDelays } });
      }
      setLoading(false);
    });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      await setDoc(doc(db, 'mosque', 'config'), form);
      toast.success('Data masjid disimpan');
    } catch {
      toast.error('Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) return toast.error('Geolocation tidak didukung browser ini');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, latitude: pos.coords.latitude, longitude: pos.coords.longitude }));
        toast.success('Koordinat diisi dari lokasi perangkat ini');
      },
      () => toast.error('Gagal mengambil lokasi')
    );
  }

  if (loading) return <p className="text-muted-foreground">Memuat...</p>;

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Data Masjid</h1>
        <p className="text-muted-foreground">Lokasi ini dipakai untuk menghitung waktu sholat.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Informasi Masjid</CardTitle>
          <CardDescription>Koordinat wajib diisi akurat untuk hasil waktu sholat yang benar.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Logo/Foto Masjid</Label>
            <p className="text-xs text-muted-foreground">
              Dipakai di layar pembuka saat TV baru dinyalakan, dan sebagai gambar cadangan kalau slide gagal
              dimuat.
            </p>
            {form.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logoUrl} alt="Logo masjid" className="h-24 w-24 rounded-md border object-contain p-1" />
            )}
            <div className="flex flex-wrap gap-2">
              <FilePicker
                accept="image/*"
                fileType="image"
                label="Pilih logo"
                onSelect={(url) => setForm({ ...form, logoUrl: url })}
              />
              {form.logoUrl && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setForm({ ...form, logoUrl: '' })}>
                  Hapus logo
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Nama Masjid</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Alamat</Label>
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Latitude</Label>
              <Input
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div className="space-y-2">
              <Label>Longitude</Label>
              <Input
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: parseFloat(e.target.value) || 0 })}
              />
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={useMyLocation}>
            Gunakan lokasi perangkat ini
          </Button>
          <div className="space-y-2">
            <Label>Metode Perhitungan</Label>
            <Select
              value={String(form.calcMethod)}
              onValueChange={(v) => setForm({ ...form, calcMethod: Number(v) })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CALC_METHODS.map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Jeda Iqomah</CardTitle>
          <CardDescription>Berapa menit setelah Adzan, Iqomah dikumandangkan.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-5 gap-3">
            {IQOMAH_ORDER.map((key) => (
              <div key={key} className="space-y-2">
                <Label className="text-xs">{PRAYER_LABELS[key]}</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.iqomahDelays[key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      iqomahDelays: { ...form.iqomahDelays, [key]: parseInt(e.target.value) || 0 },
                    })
                  }
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Dalam menit.</p>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
