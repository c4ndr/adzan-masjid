'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AdzanSoundMode, DisplaySettings, PrayerName } from '@/lib/types';
import { DEFAULT_THEME_ID } from '@/lib/themes';
import { DEFAULT_ADZAN_BEEP_DATA_URI, PRAYER_SOUND_ORDER, defaultAdzanSoundByPrayer } from '@/lib/sound';
import { PRAYER_LABELS } from '@/lib/prayer-times';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FilePicker } from '@/components/file-picker';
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

export default function SuaraPage() {
  // Halaman ini cuma mengubah bagian Suara (adzan + iqomah) dari settings/display — field lain
  // (tema, background, QRIS, dll) dimuat juga supaya tidak hilang saat disimpan, tapi tidak
  // ditampilkan di sini (lihat /admin/tampilan & /admin/background untuk field lainnya).
  const [form, setForm] = useState<DisplaySettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'display')).then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<DisplaySettings>;
        setForm({
          ...EMPTY,
          ...data,
          adzanSoundByPrayer: { ...defaultAdzanSoundByPrayer(), ...data.adzanSoundByPrayer },
        });
      }
      setLoading(false);
    });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'settings', 'display'),
        {
          adzanDefaultSoundUrl: form.adzanDefaultSoundUrl,
          adzanSoundByPrayer: form.adzanSoundByPrayer,
          iqomahBeepUrl: form.iqomahBeepUrl,
        },
        { merge: true }
      );
      toast.success('Suara disimpan');
    } catch {
      toast.error('Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }

  function previewSound(url: string) {
    const audio = new Audio(url || DEFAULT_ADZAN_BEEP_DATA_URI);
    audio.play().catch(() => toast.error('Gagal memutar suara'));
  }

  function setPrayerSoundMode(prayer: PrayerName, mode: AdzanSoundMode) {
    setForm({
      ...form,
      adzanSoundByPrayer: {
        ...form.adzanSoundByPrayer,
        [prayer]: { ...form.adzanSoundByPrayer[prayer], mode },
      },
    });
  }

  function setPrayerSoundUrl(prayer: PrayerName, url: string) {
    setForm({
      ...form,
      adzanSoundByPrayer: {
        ...form.adzanSoundByPrayer,
        [prayer]: { ...form.adzanSoundByPrayer[prayer], url },
      },
    });
  }

  if (loading) return <p className="text-muted-foreground">Memuat...</p>;

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Suara</h1>
        <p className="text-muted-foreground">Atur suara adzan dan beep tanda iqomah selesai di TV.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Suara Iqomah</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label>Beep saat hitung mundur iqomah selesai (dibunyikan 2x)</Label>
          <p className="text-xs text-muted-foreground">Kosongkan untuk pakai beep bawaan.</p>
          {form.iqomahBeepUrl && (
            <p className="text-xs text-muted-foreground">
              File: <span className="font-medium">{form.iqomahBeepUrl.split('/').pop()}</span>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <FilePicker
              accept="audio/*"
              fileType="audio"
              label="Pilih file suara"
              onSelect={(url) => setForm({ ...form, iqomahBeepUrl: url })}
            />
            {form.iqomahBeepUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setForm({ ...form, iqomahBeepUrl: '' })}
              >
                Pakai beep bawaan
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => previewSound(form.iqomahBeepUrl)}>
              Coba suara
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Suara Adzan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Suara Default (dipakai saat mode &quot;Otomatis&quot;)</Label>
            <p className="text-xs text-muted-foreground">Kosongkan untuk pakai beep bawaan.</p>
            {form.adzanDefaultSoundUrl && (
              <p className="text-xs text-muted-foreground">
                File: <span className="font-medium">{form.adzanDefaultSoundUrl.split('/').pop()}</span>
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <FilePicker
                accept="audio/*"
                fileType="audio"
                label="Pilih file suara"
                onSelect={(url) => setForm({ ...form, adzanDefaultSoundUrl: url })}
              />
              {form.adzanDefaultSoundUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setForm({ ...form, adzanDefaultSoundUrl: '' })}
                >
                  Pakai beep bawaan
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => previewSound(form.adzanDefaultSoundUrl)}
              >
                Coba suara
              </Button>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Atur per waktu sholat — Otomatis (pakai suara default di atas), Nonaktif (tidak bunyi), atau
            Kustom (suara sendiri khusus waktu ini).
          </p>

          {PRAYER_SOUND_ORDER.map((prayer) => {
            const setting = form.adzanSoundByPrayer[prayer];
            return (
              <div key={prayer} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <Label>{PRAYER_LABELS[prayer]}</Label>
                  <Select
                    value={setting.mode}
                    onValueChange={(v) => setPrayerSoundMode(prayer, v as AdzanSoundMode)}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Otomatis</SelectItem>
                      <SelectItem value="off">Nonaktif</SelectItem>
                      <SelectItem value="custom">Kustom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {setting.mode === 'custom' && (
                  <div className="space-y-2">
                    {setting.url && (
                      <p className="text-xs text-muted-foreground">
                        File: <span className="font-medium">{setting.url.split('/').pop()}</span>
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <FilePicker
                        accept="audio/*"
                        fileType="audio"
                        label="Pilih file suara"
                        onSelect={(url) => setPrayerSoundUrl(prayer, url)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => previewSound(setting.url)}
                      >
                        Coba suara
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? 'Menyimpan...' : 'Simpan'}
      </Button>
    </div>
  );
}
