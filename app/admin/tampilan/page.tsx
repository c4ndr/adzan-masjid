'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AdzanSoundMode, DisplayLayout, DisplaySettings, PrayerName } from '@/lib/types';
import { THEMES, DEFAULT_THEME_ID, CUSTOM_THEME_ID, LAYOUT_LABELS } from '@/lib/themes';
import { THEME_TOKENS, THEME_CATEGORY_LABELS, type ThemeCategory } from '@/lib/theme-tokens';
import { DEFAULT_ADZAN_BEEP_DATA_URI, PRAYER_SOUND_ORDER, defaultAdzanSoundByPrayer } from '@/lib/sound';
import { PRAYER_LABELS } from '@/lib/prayer-times';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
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

export default function TampilanPage() {
  const [form, setForm] = useState<DisplaySettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Input teks terpisah (bukan langsung angka terkontrol) supaya field-nya bisa dikosongkan dulu
  // sebelum ketik ulang — kalau langsung terikat ke form.fontScale, tiap dihapus langsung "lompat" balik ke 100.
  const [fontScaleText, setFontScaleText] = useState('100');
  const [prayerScaleText, setPrayerScaleText] = useState('100');

  useEffect(() => {
    getDoc(doc(db, 'settings', 'display')).then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<DisplaySettings> & { backgroundImageUrl?: string };
        const merged = {
          ...EMPTY,
          ...data,
          backgroundImages: data.backgroundImages ?? (data.backgroundImageUrl ? [data.backgroundImageUrl] : []),
          adzanSoundByPrayer: { ...defaultAdzanSoundByPrayer(), ...data.adzanSoundByPrayer },
        };
        setForm(merged);
        setFontScaleText(String(Math.round(merged.fontScale * 100)));
        setPrayerScaleText(String(Math.round(merged.prayerTimesScale * 100)));
      }
      setLoading(false);
    });
  }, []);

  function commitScale(
    text: string,
    setText: (v: string) => void,
    field: 'fontScale' | 'prayerTimesScale',
    min: number,
    max: number
  ) {
    const num = parseInt(text, 10);
    const clamped = Math.min(max, Math.max(min, Number.isNaN(num) ? 100 : num));
    setText(String(clamped));
    setForm((f) => ({ ...f, [field]: clamped / 100 }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'display'), {
        ...form,
        backgroundImages: form.backgroundImages.filter((url) => url.trim()),
      });
      toast.success('Tampilan disimpan');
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

  function applyTheme(themeId: string | null) {
    if (!themeId || themeId === CUSTOM_THEME_ID) {
      setForm({ ...form, themeId: CUSTOM_THEME_ID });
      return;
    }
    const theme = THEMES.find((t) => t.id === themeId);
    if (!theme) return;
    setForm({
      ...form,
      themeId,
      backgroundColor: theme.backgroundColor,
      accentColor: theme.accentColor,
      layoutStyle: theme.layout,
    });
  }

  function applyThemeToken(id: string) {
    const token = THEME_TOKENS.find((t) => t.id === id);
    if (!token) return;
    setForm({
      ...form,
      themeId: id,
      backgroundColor: token.bg,
      accentColor: token.accent,
      layoutStyle: 'themed',
    });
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
        <h1 className="text-2xl font-semibold">Tampilan</h1>
        <p className="text-muted-foreground">Atur background, tema, dan suara adzan di TV.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tema</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label>Pilih tema warna</Label>
          <Select value={form.themeId} onValueChange={applyTheme}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEMES.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.label}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_THEME_ID}>Kustom</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Tiap tema sudah termasuk gaya layout (susunan jam &amp; jadwal) sekaligus. Pilih "Kustom" untuk atur
            warna dan layout sendiri-sendiri.
          </p>

          {form.themeId === CUSTOM_THEME_ID && (
            <div className="space-y-2 pt-2">
              <Label>Layout</Label>
              <Select
                value={form.layoutStyle}
                onValueChange={(v) => setForm({ ...form, layoutStyle: v as DisplayLayout })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(LAYOUT_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tema Lengkap (10 Tema)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-xs text-muted-foreground">
            Paket tema siap pakai dengan 3 layar (Utama, Hitung Mundur Iqamah, Mode Media Penuh) sekaligus.
            Pilih salah satu di bawah — beda dari &quot;Tema&quot; lama di atas yang cuma atur warna &amp; layout satu-satu.
          </p>
          {(Object.keys(THEME_CATEGORY_LABELS) as ThemeCategory[]).map((cat) => (
            <div key={cat} className="space-y-2">
              <Label>{THEME_CATEGORY_LABELS[cat]}</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {THEME_TOKENS.filter((t) => t.category === cat).map((t) => {
                  const active = form.layoutStyle === 'themed' && form.themeId === t.id;
                  const shortLabel = t.label.replace(`${THEME_CATEGORY_LABELS[cat]} · `, '');
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => applyThemeToken(t.id)}
                      className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors ${
                        active ? 'border-primary ring-2 ring-primary/40' : 'border-input hover:bg-accent'
                      }`}
                    >
                      <span className="flex h-7 w-7 shrink-0 overflow-hidden rounded-md border border-black/10">
                        <span style={{ background: t.bg, width: '50%', height: '100%' }} />
                        <span style={{ background: t.accent, width: '50%', height: '100%' }} />
                      </span>
                      <span className="min-w-0 truncate">{shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ukuran Font</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Skala semua tulisan di layar TV sekaligus (jam, jadwal, ticker, dll) — 100% = ukuran bawaan.
            Sesuaikan kalau teks kurang/terlalu besar di TV kamu.
          </p>
          <div className="flex items-center gap-3">
            <Input
              type="text"
              inputMode="numeric"
              value={fontScaleText}
              onChange={(e) => setFontScaleText(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => commitScale(fontScaleText, setFontScaleText, 'fontScale', 25, 200)}
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">%</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setForm({ ...form, fontScale: 1 });
                setFontScaleText('100');
              }}
            >
              Reset ke 100%
            </Button>
          </div>

          <div className="space-y-2 border-t pt-3">
            <Label>Ukuran kartu jam waktu sholat</Label>
            <p className="text-xs text-muted-foreground">
              Khusus kartu jadwal sholat yang melayang di bawah layar (layout Kartu) — terpisah dari skala
              font di atas.
            </p>
            <div className="flex items-center gap-3">
              <Input
                type="text"
                inputMode="numeric"
                value={prayerScaleText}
                onChange={(e) => setPrayerScaleText(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={() => commitScale(prayerScaleText, setPrayerScaleText, 'prayerTimesScale', 25, 300)}
                className="w-24"
              />
              <span className="text-sm text-muted-foreground">%</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setForm({ ...form, prayerTimesScale: 1 });
                  setPrayerScaleText('100');
                }}
              >
                Reset ke 100%
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kepengurusan, Jadwal Kajian &amp; Kas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Pilih apakah tiap konten ditampilkan sama sekali, dan kalau ya, apakah ikut bergilir di Slide
            atau dipatenkan tampil kecil permanen di pojok layar seperti QRIS.
          </p>
          <div className="flex items-center justify-between">
            <Label>Tampilkan Kas Masjid (saldo &amp; mutasi)</Label>
            <Switch checked={form.kasEnabled} onCheckedChange={(v) => setForm({ ...form, kasEnabled: v })} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Tampilkan Kepengurusan Masjid</Label>
              <Switch
                checked={form.kepengurusanEnabled}
                onCheckedChange={(v) => setForm({ ...form, kepengurusanEnabled: v })}
              />
            </div>
            {form.kepengurusanEnabled && (
              <Select
                value={form.kepengurusanDisplayMode}
                onValueChange={(v) => setForm({ ...form, kepengurusanDisplayMode: v as 'slideshow' | 'fixed' })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="slideshow">Ikut bergilir di Slide</SelectItem>
                  <SelectItem value="fixed">Patenkan di pojok layar</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Tampilkan Jadwal Kajian</Label>
              <Switch
                checked={form.kajianEnabled}
                onCheckedChange={(v) => setForm({ ...form, kajianEnabled: v })}
              />
            </div>
            {form.kajianEnabled && (
              <Select
                value={form.kajianDisplayMode}
                onValueChange={(v) => setForm({ ...form, kajianDisplayMode: v as 'slideshow' | 'fixed' })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="slideshow">Ikut bergilir di Slide</SelectItem>
                  <SelectItem value="fixed">Patenkan di pojok layar</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">QRIS Donasi</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Tampilkan QRIS kecil permanen di pojok layar</Label>
            <Switch
              checked={form.qrisEnabled}
              onCheckedChange={(v) => setForm({ ...form, qrisEnabled: v })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Pilih gambar QRIS dari folder upload khusus masjid ini, atau upload baru. Ini terpisah dari fitur
            Slide — selalu tampil, tidak ikut bergilir.
          </p>
          {form.qrisImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.qrisImageUrl} alt="Preview QRIS" className="h-32 w-32 rounded-md object-cover" />
          )}
          <FilePicker
            accept="image/*"
            fileType="image"
            label="Pilih gambar QRIS"
            onSelect={(url) => setForm({ ...form, qrisImageUrl: url })}
          />
          <div className="space-y-2">
            <Label>Label di bawah QRIS</Label>
            <Input value={form.qrisLabel} onChange={(e) => setForm({ ...form, qrisLabel: e.target.value })} />
          </div>
        </CardContent>
      </Card>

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
            <Label>Suara Default (dipakai saat mode "Otomatis")</Label>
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pemberitahuan Harap Tenang</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Muncul penuh layar begitu waktu iqomah tiba, mengingatkan jamaah untuk tenang &amp; silent HP.
          </p>
          <div className="space-y-2">
            <Label>Judul besar</Label>
            <Input
              value={form.silentNoticeTitle}
              onChange={(e) => setForm({ ...form, silentNoticeTitle: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Pesan</Label>
            <Textarea
              value={form.silentNoticeMessage}
              onChange={(e) => setForm({ ...form, silentNoticeMessage: e.target.value })}
              rows={2}
            />
          </div>
          <div className="space-y-2">
            <Label>Durasi tampil (detik)</Label>
            <Input
              type="number"
              min={10}
              value={form.silentNoticeDurationSec}
              onChange={(e) =>
                setForm({ ...form, silentNoticeDurationSec: parseInt(e.target.value) || 90 })
              }
              className="w-24"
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
