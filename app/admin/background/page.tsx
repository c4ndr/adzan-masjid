'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { DisplaySettings } from '@/lib/types';
import { DEFAULT_THEME_ID, CUSTOM_THEME_ID } from '@/lib/themes';
import { defaultAdzanSoundByPrayer } from '@/lib/sound';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FilePicker } from '@/components/file-picker';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const EMPTY: DisplaySettings = {
  backgroundType: 'color',
  backgroundColor: '#0f172a',
  backgroundImages: [],
  backgroundSlideshowIntervalSec: 15,
  clockStyle: 'digital',
  accentColor: '#22c55e',
  themeId: DEFAULT_THEME_ID,
  layoutStyle: 'classic',
  adzanDefaultSoundUrl: '',
  adzanSoundByPrayer: defaultAdzanSoundByPrayer(),
  iqomahBeepUrl: '',
  qrisEnabled: false,
  qrisImageUrl: '',
  qrisLabel: 'Scan untuk Donasi',
  silentNoticeDurationSec: 90,
  silentNoticeTitle: 'Harap Tenang',
  silentNoticeMessage: 'Sholat akan segera dimulai. Mohon nonaktifkan atau silent HP Anda.',
  kepengurusanEnabled: true,
  kepengurusanDisplayMode: 'slideshow',
  kajianEnabled: true,
  kajianDisplayMode: 'slideshow',
  kasEnabled: true,
  fontScale: 1,
  prayerTimesScale: 1,
};

export default function BackgroundPage() {
  // Halaman ini cuma mengubah bagian Background dari settings/display — field lain (tema, suara,
  // QRIS, dll) dimuat juga supaya tidak hilang saat disimpan, tapi tidak ditampilkan di sini.
  const [form, setForm] = useState<DisplaySettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'display')).then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<DisplaySettings> & { backgroundImageUrl?: string };
        setForm({
          ...EMPTY,
          ...data,
          backgroundImages: data.backgroundImages ?? (data.backgroundImageUrl ? [data.backgroundImageUrl] : []),
          adzanSoundByPrayer: { ...defaultAdzanSoundByPrayer(), ...data.adzanSoundByPrayer },
        });
      }
      setLoading(false);
    });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      // Pakai merge:true dan cuma kirim field background — supaya field lain (yang mungkin belum
      // ada di dokumen lama) tidak ikut "berubah" di mata Firestore rules dan ditolak untuk role pengurus.
      await setDoc(
        doc(db, 'settings', 'display'),
        {
          backgroundType: form.backgroundType,
          backgroundColor: form.backgroundColor,
          backgroundImages: form.backgroundImages.filter((url) => url.trim()),
          backgroundSlideshowIntervalSec: form.backgroundSlideshowIntervalSec,
          themeId: form.themeId,
          clockStyle: form.clockStyle,
          accentColor: form.accentColor,
        },
        { merge: true }
      );
      toast.success('Background disimpan');
    } catch {
      toast.error('Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }

  function updateImage(index: number, url: string) {
    const next = [...form.backgroundImages];
    next[index] = url;
    setForm({ ...form, backgroundImages: next });
  }

  function removeImage(index: number) {
    setForm({ ...form, backgroundImages: form.backgroundImages.filter((_, i) => i !== index) });
  }

  if (loading) return <p className="text-muted-foreground">Memuat...</p>;

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Background</h1>
        <p className="text-muted-foreground">Atur background, gaya jam, dan warna aksen yang tampil di TV masjid.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Background</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Jenis Background</Label>
            <Select
              value={form.backgroundType}
              onValueChange={(v) => setForm({ ...form, backgroundType: v as 'color' | 'image' })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="color">Warna polos</SelectItem>
                <SelectItem value="image">Gambar</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {form.backgroundType === 'color' ? (
            <div className="space-y-2">
              <Label>Warna Background</Label>
              <Input
                type="color"
                value={form.backgroundColor}
                onChange={(e) => setForm({ ...form, backgroundColor: e.target.value, themeId: CUSTOM_THEME_ID })}
                className="h-10 w-20 p-1"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Pilih gambar dari folder upload khusus masjid ini, atau upload baru. Bisa lebih dari 1 gambar —
                akan bergilir otomatis.
              </p>
              {form.backgroundImages.map((url, i) => (
                <div key={i} className="flex items-center gap-2">
                  {url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="Preview" className="h-12 w-20 shrink-0 rounded-md object-cover" />
                  )}
                  <FilePicker
                    accept="image/*"
                    fileType="image"
                    label="Ganti gambar"
                    onSelect={(newUrl) => updateImage(i, newUrl)}
                  />
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeImage(i)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
              <FilePicker
                accept="image/*"
                fileType="image"
                label="Tambah gambar"
                onSelect={(url) => setForm({ ...form, backgroundImages: [...form.backgroundImages, url] })}
              />

              {form.backgroundImages.length > 1 && (
                <div className="space-y-2">
                  <Label>Durasi tiap gambar (detik)</Label>
                  <Input
                    type="number"
                    min={3}
                    value={form.backgroundSlideshowIntervalSec}
                    onChange={(e) =>
                      setForm({ ...form, backgroundSlideshowIntervalSec: parseInt(e.target.value) || 15 })
                    }
                    className="w-24"
                  />
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>Gaya Jam</Label>
            <Select
              value={form.clockStyle}
              onValueChange={(v) => setForm({ ...form, clockStyle: v as 'digital' | 'analog' })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="digital">Digital</SelectItem>
                <SelectItem value="analog">Analog</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Warna Aksen</Label>
            <Input
              type="color"
              value={form.accentColor}
              onChange={(e) => setForm({ ...form, accentColor: e.target.value, themeId: CUSTOM_THEME_ID })}
              className="h-10 w-20 p-1"
            />
          </div>
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? 'Menyimpan...' : 'Simpan'}
      </Button>
    </div>
  );
}
