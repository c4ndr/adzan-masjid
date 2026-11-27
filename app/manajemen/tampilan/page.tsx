'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FilePicker } from '@/components/file-picker';
import { QrScanButton } from '@/components/manajemen/qr-scan-button';
import { LAYOUT_LABELS } from '@/lib/themes';
import { THEME_TOKENS, THEME_CATEGORY_LABELS, type ThemeCategory } from '@/lib/theme-tokens';
import { toast } from 'sonner';

interface Device { id: string; name: string; lastSeenAt: string | null; online: boolean; revoked: boolean }
type SlideType = 'media' | 'friday_report' | 'program_progress' | 'fund_balances' | 'qris' | 'announcement';
interface SlideItem {
  id: string; type: SlideType; isActive: boolean; sortOrder: number; durationSeconds: number;
  programId: string | null; mediaUrl: string | null; mediaType: 'image' | 'video' | null; announcementText: string | null;
  label: string | null; scheduleEnabled: boolean; startTime: string | null; endTime: string | null;
}
type TickerCategory = 'hadith' | 'prayer' | 'intention' | 'announcement';
interface TickerItem { id: string; category: TickerCategory; arabicText: string | null; latinText: string | null; translation: string | null; isActive: boolean }
interface ProgramOption { id: string; name: string }

const PRAYER_SOUND_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
const PRAYER_LABEL: Record<string, string> = { Fajr: 'Subuh', Dhuhr: 'Dzuhur', Asr: 'Ashar', Maghrib: 'Maghrib', Isha: 'Isya' };

interface AdzanSound { mode: 'auto' | 'off' | 'custom'; url: string }
interface ThemeState {
  backgroundType: 'color' | 'image';
  backgroundColor: string;
  backgroundImages: string[];
  backgroundSlideshowIntervalSec: number;
  clockStyle: 'digital' | 'analog';
  accentColor: string;
  themeId: string;
  layoutStyle: string;
  adzanDefaultSoundUrl: string;
  adzanSoundByPrayer: Record<string, AdzanSound>;
  iqomahBeepUrl: string;
  silentNoticeDurationSec: number;
  silentNoticeTitle: string;
  silentNoticeMessage: string;
  kepengurusanEnabled: boolean;
  committeeDisplayStyle: 'table' | 'chart';
  kajianEnabled: boolean;
  kasEnabled: boolean;
  tickerInfoMode: 'all' | 'hadits' | 'doa' | 'niat' | 'pengumuman' | 'none';
  haditsFullscreenEnabled: boolean;
  silentNoticeEnabled: boolean;
  phbiEnabled: boolean;
  fridayBannerEnabled: boolean;
  fontScale: number;
  prayerTimesScale: number;
}

const DEFAULT_THEME: ThemeState = {
  backgroundType: 'color',
  backgroundColor: '#0f172a',
  backgroundImages: [],
  backgroundSlideshowIntervalSec: 15,
  clockStyle: 'digital',
  accentColor: '#22c55e',
  themeId: 'custom',
  layoutStyle: 'classic',
  adzanDefaultSoundUrl: '',
  adzanSoundByPrayer: Object.fromEntries(PRAYER_SOUND_ORDER.map((p) => [p, { mode: 'off', url: '' }])),
  iqomahBeepUrl: '',
  silentNoticeDurationSec: 90,
  silentNoticeTitle: 'Harap Tenang',
  silentNoticeMessage: 'Sholat akan segera dimulai. Mohon nonaktifkan atau silent HP Anda.',
  kepengurusanEnabled: true,
  committeeDisplayStyle: 'table',
  kajianEnabled: true,
  kasEnabled: true,
  tickerInfoMode: 'all',
  haditsFullscreenEnabled: true,
  silentNoticeEnabled: true,
  phbiEnabled: true,
  fridayBannerEnabled: true,
  fontScale: 1,
  prayerTimesScale: 1,
};

const SLIDE_TYPE_LABEL: Record<SlideType, string> = {
  media: 'Media (gambar/video)',
  friday_report: 'Laporan Jumat',
  program_progress: 'Progres Program',
  fund_balances: 'Saldo Pos Dana',
  qris: 'QRIS',
  announcement: 'Pengumuman',
};

const TICKER_CATEGORY_LABEL: Record<TickerCategory, string> = {
  hadith: 'Hadits',
  prayer: 'Doa',
  intention: 'Niat',
  announcement: 'Pengumuman',
};

export default function TampilanTvPage() {
  const { mosqueId, can } = useActiveMembership();

  const [devices, setDevices] = useState<Device[]>([]);
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [tickers, setTickers] = useState<TickerItem[]>([]);
  const [tickerMode, setTickerMode] = useState<'fund_summary' | 'last_friday_infaq' | 'custom'>('fund_summary');
  const [tickerCustomText, setTickerCustomText] = useState('');
  const [showExpenseDetail, setShowExpenseDetail] = useState(false);
  const [refreshSeconds, setRefreshSeconds] = useState(60);

  const searchParams = useSearchParams();
  const [deviceName, setDeviceName] = useState('');
  const [pairCode, setPairCode] = useState('');
  const [addingDevice, setAddingDevice] = useState(false);

  const [slideType, setSlideType] = useState<SlideType>('media');
  const [slideProgramId, setSlideProgramId] = useState('');
  const [slideAnnouncement, setSlideAnnouncement] = useState('');
  const [slideDuration, setSlideDuration] = useState('15');
  const [slideFile, setSlideFile] = useState<File | null>(null);
  const [slideMediaUrl, setSlideMediaUrl] = useState<string | null>(null);
  const [slideLabel, setSlideLabel] = useState('');
  const [slideScheduleEnabled, setSlideScheduleEnabled] = useState(false);
  const [slideStartTime, setSlideStartTime] = useState('18:00');
  const [slideEndTime, setSlideEndTime] = useState('20:00');
  const [addingSlide, setAddingSlide] = useState(false);

  const [tickerCategory, setTickerCategory] = useState<TickerCategory>('hadith');
  const [tickerArabic, setTickerArabic] = useState('');
  const [tickerLatin, setTickerLatin] = useState('');
  const [tickerTranslation, setTickerTranslation] = useState('');

  const [theme, setTheme] = useState<ThemeState>(DEFAULT_THEME);
  const [fontScaleText, setFontScaleText] = useState('100');
  const [prayerScaleText, setPrayerScaleText] = useState('100');
  const [savingTheme, setSavingTheme] = useState(false);

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/display-devices?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setDevices(d.devices ?? []));
    fetch(`/api/manajemen/display-slides?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setSlides(d.slides ?? []));
    fetch(`/api/manajemen/programs?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setPrograms(d.programs ?? []));
    fetch(`/api/manajemen/content-tickers?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setTickers(d.tickers ?? []));
    fetch(`/api/manajemen/display-settings?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => {
      if (!d.settings) return;
      setTickerMode(d.settings.tickerMode);
      setTickerCustomText(d.settings.tickerCustomText ?? '');
      setShowExpenseDetail(d.settings.showExpenseDetail);
      setRefreshSeconds(d.settings.refreshSeconds);
    });
    fetch(`/api/manajemen/display-theme?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => {
      if (!d.theme) return;
      const merged = { ...DEFAULT_THEME, ...d.theme };
      setTheme(merged);
      setFontScaleText(String(Math.round(merged.fontScale * 100)));
      setPrayerScaleText(String(Math.round(merged.prayerTimesScale * 100)));
    });
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [mosqueId]);

  // Hasil scan QR dari layar TV (?pairCode=XXXXXX) — auto-isi field kode supaya admin cuma
  // perlu scan + isi nama perangkat, tidak perlu ketik kode manual.
  useEffect(() => {
    const fromQr = searchParams.get('pairCode');
    if (fromQr) setPairCode(fromQr.toUpperCase());
  }, [searchParams]);

  async function addDevice() {
    if (!mosqueId || !pairCode.trim()) {
      return toast.error('Kode dari TV wajib diisi');
    }
    setAddingDevice(true);
    try {
      const res = await fetch('/api/manajemen/display-devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mosqueId, name: deviceName.trim(), code: pairCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghubungkan perangkat');
      toast.success(`TV "${data.device?.name ?? deviceName.trim()}" berhasil terhubung`);
      setDeviceName('');
      setPairCode('');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghubungkan perangkat');
    } finally {
      setAddingDevice(false);
    }
  }

  async function revokeDevice(id: string) {
    const res = await fetch(`/api/manajemen/display-devices/${id}/revoke`, { method: 'POST' });
    if (!res.ok) return toast.error('Gagal mencabut perangkat');
    toast.success('Perangkat dicabut');
    load();
  }

  async function deleteDevice(id: string, name: string) {
    if (!confirm(`Hapus perangkat "${name}" dari daftar? TV yang masih pakai kode ini akan otomatis minta pasang ulang.`)) return;
    const res = await fetch(`/api/manajemen/display-devices/${id}`, { method: 'DELETE' });
    if (!res.ok) return toast.error('Gagal menghapus perangkat');
    toast.success('Perangkat dihapus');
    load();
  }

  // QR dari TV isinya URL (".../tampilan?pairCode=XXXXXX") — kalau bukan URL (jarang, atau versi
  // lama), anggap saja isinya langsung kodenya.
  function handleQrScan(text: string) {
    let code = text;
    try {
      code = new URL(text).searchParams.get('pairCode') ?? text;
    } catch {
      // bukan URL, pakai apa adanya
    }
    setPairCode(code.toUpperCase().slice(0, 6));
    toast.success('Kode terbaca dari QR');
  }

  async function saveSettings() {
    if (!mosqueId) return;
    const res = await fetch('/api/manajemen/display-settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mosqueId, tickerMode, tickerCustomText: tickerCustomText || null, showExpenseDetail, refreshSeconds }),
    });
    if (!res.ok) return toast.error('Gagal menyimpan pengaturan');
    toast.success('Pengaturan tersimpan');
  }

  async function saveTheme() {
    if (!mosqueId) return;
    setSavingTheme(true);
    try {
      const res = await fetch('/api/manajemen/display-theme', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mosqueId, ...theme }),
      });
      if (!res.ok) throw new Error('Gagal menyimpan tema');
      toast.success('Tema tersimpan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan tema');
    } finally {
      setSavingTheme(false);
    }
  }

  function applyThemeToken(id: string) {
    const token = THEME_TOKENS.find((t) => t.id === id);
    if (!token) return;
    setTheme({ ...theme, themeId: id, backgroundColor: token.bg, accentColor: token.accent, layoutStyle: 'themed' });
  }

  function commitScale(text: string, setText: (v: string) => void, field: 'fontScale' | 'prayerTimesScale', min: number, max: number) {
    const num = parseInt(text, 10);
    const clamped = Math.min(max, Math.max(min, Number.isNaN(num) ? 100 : num));
    setText(String(clamped));
    setTheme((t) => ({ ...t, [field]: clamped / 100 }));
  }

  function setPrayerSoundMode(prayer: string, mode: AdzanSound['mode']) {
    setTheme({ ...theme, adzanSoundByPrayer: { ...theme.adzanSoundByPrayer, [prayer]: { ...theme.adzanSoundByPrayer[prayer], mode } } });
  }

  function setPrayerSoundUrl(prayer: string, url: string) {
    setTheme({ ...theme, adzanSoundByPrayer: { ...theme.adzanSoundByPrayer, [prayer]: { ...theme.adzanSoundByPrayer[prayer], url } } });
  }

  function previewSound(url: string) {
    if (!url) return toast.info('Kosong = pakai beep bawaan, cuma bisa didengar langsung di TV');
    const audio = new Audio(url);
    audio.play().catch(() => toast.error('Gagal memutar suara'));
  }

  async function addSlide() {
    if (!mosqueId) return;
    if (slideType === 'program_progress' && !slideProgramId) return toast.error('Pilih program');
    if (slideType === 'media' && !slideFile && !slideMediaUrl) return toast.error('Pilih file media');
    setAddingSlide(true);
    try {
      const formData = new FormData();
      formData.append('mosqueId', mosqueId);
      formData.append('type', slideType);
      formData.append('durationSeconds', slideDuration);
      if (slideType === 'program_progress') formData.append('programId', slideProgramId);
      if (slideType === 'announcement') formData.append('announcementText', slideAnnouncement);
      if (slideType === 'media' && (slideFile || slideMediaUrl)) {
        if (slideFile) {
          formData.append('file', slideFile);
        } else if (slideMediaUrl) {
          formData.append('mediaPath', decodeURIComponent(slideMediaUrl.replace(/^\/api\/files\//, '')));
        }
        formData.append('label', slideLabel);
        formData.append('scheduleEnabled', slideScheduleEnabled ? '1' : '0');
        if (slideScheduleEnabled) {
          formData.append('startTime', slideStartTime);
          formData.append('endTime', slideEndTime);
        }
      }

      const res = await fetch('/api/manajemen/display-slides', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah slide');
      toast.success('Slide ditambahkan');
      setSlideProgramId(''); setSlideAnnouncement(''); setSlideFile(null); setSlideMediaUrl(null); setSlideDuration('15');
      setSlideLabel(''); setSlideScheduleEnabled(false); setSlideStartTime('18:00'); setSlideEndTime('20:00');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah slide');
    } finally {
      setAddingSlide(false);
    }
  }

  async function toggleSlide(id: string, isActive: boolean) {
    const res = await fetch(`/api/manajemen/display-slides/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive }),
    });
    if (!res.ok) return toast.error('Gagal mengubah slide');
    load();
  }

  async function updateSlideSchedule(id: string, patch: { scheduleEnabled?: boolean; startTime?: string; endTime?: string }) {
    const res = await fetch(`/api/manajemen/display-slides/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
    });
    if (!res.ok) return toast.error('Gagal mengubah jam tayang');
    load();
  }

  async function moveSlide(index: number, direction: -1 | 1) {
    const target = slides[index + direction];
    const current = slides[index];
    if (!target) return;
    await Promise.all([
      fetch(`/api/manajemen/display-slides/${current.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sortOrder: target.sortOrder }) }),
      fetch(`/api/manajemen/display-slides/${target.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sortOrder: current.sortOrder }) }),
    ]);
    load();
  }

  async function deleteSlide(id: string) {
    const res = await fetch(`/api/manajemen/display-slides/${id}`, { method: 'DELETE' });
    if (!res.ok) return toast.error('Gagal menghapus slide');
    load();
  }

  async function addTicker() {
    if (!mosqueId || (!tickerArabic.trim() && !tickerLatin.trim() && !tickerTranslation.trim())) {
      return toast.error('Isi minimal salah satu: teks Arab, Latin, atau Terjemahan');
    }
    const res = await fetch('/api/manajemen/content-tickers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mosqueId, category: tickerCategory, arabicText: tickerArabic || null, latinText: tickerLatin || null, translation: tickerTranslation }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || 'Gagal menambah konten');
    setTickerArabic(''); setTickerLatin(''); setTickerTranslation('');
    toast.success('Konten ditambahkan');
    load();
  }

  async function toggleTicker(id: string, isActive: boolean) {
    const res = await fetch(`/api/manajemen/content-tickers/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive }) });
    if (!res.ok) return toast.error('Gagal mengubah konten');
    load();
  }

  async function deleteTicker(id: string) {
    const res = await fetch(`/api/manajemen/content-tickers/${id}`, { method: 'DELETE' });
    if (!res.ok) return toast.error('Gagal menghapus konten');
    load();
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('manageTvDisplay')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mengelola Tampilan TV.</p>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Tampilan TV</h1>
        <p style={{ color: '#5B635C' }}>Perangkat TV, slide, teks berjalan INFO, dan privasi data yang tampil di layar.</p>
      </div>

      <Tabs defaultValue="perangkat">
        <TabsList>
          <TabsTrigger value="perangkat">Perangkat</TabsTrigger>
          <TabsTrigger value="slide">Slide</TabsTrigger>
          <TabsTrigger value="pengaturan">Pengaturan</TabsTrigger>
          <TabsTrigger value="konten">Konten Ticker</TabsTrigger>
          <TabsTrigger value="tema">Tema TV</TabsTrigger>
          <TabsTrigger value="suara">Suara Adzan</TabsTrigger>
        </TabsList>

        <TabsContent value="perangkat" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Hubungkan TV baru</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs" style={{ color: '#5B635C' }}>
                Nyalakan TV, buka halaman tampilan — TV akan menunjukkan kode 6 karakter + QR. Scan
                pakai kamera perangkat ini (tombol di bawah), scan pakai aplikasi kamera HP lain
                (kode terisi otomatis kalau sudah login), atau ketik manual.
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  className="w-40 text-center font-mono uppercase tracking-widest"
                  placeholder="KODE TV"
                  maxLength={6}
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                />
                <QrScanButton onScan={handleQrScan} />
                <Input className="flex-1" placeholder="Nama perangkat (opsional), mis. TV Ruang Utama" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} />
                <Button onClick={addDevice} disabled={addingDevice} style={{ background: '#14532D' }}>
                  {addingDevice ? 'Menghubungkan...' : '+ Hubungkan TV'}
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Perangkat TV</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {devices.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 rounded-md border p-3" style={{ borderColor: '#E4E2D9' }}>
                  <div>
                    <p style={{ color: '#1A1D1A' }}>{d.name}</p>
                    <p className="text-xs" style={{ color: '#5B635C' }}>
                      {d.revoked ? 'Dicabut' : d.online ? 'Online' : d.lastSeenAt ? `Terakhir sinkron ${new Date(d.lastSeenAt).toLocaleString('id-ID')}` : 'Belum pernah terhubung'}
                    </p>
                  </div>
                  <Badge style={d.revoked ? { background: '#E4E2D9', color: '#5B635C' } : d.online ? { background: '#DCEFE3', color: '#14532D' } : { background: '#FBF0DC', color: '#7A4B00' }}>
                    {d.revoked ? 'Dicabut' : d.online ? 'Online' : 'Offline'}
                  </Badge>
                  <div className="flex shrink-0 gap-2">
                    {!d.revoked && <Button variant="outline" size="sm" onClick={() => revokeDevice(d.id)}>Cabut</Button>}
                    <Button variant="outline" size="sm" onClick={() => deleteDevice(d.id, d.name)} style={{ color: '#9B2C1F' }}>
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
              {devices.length === 0 && <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada perangkat TV.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="slide" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Tambah slide</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label>Jenis slide</Label>
                <Select value={slideType} onValueChange={(v) => setSlideType(v as SlideType)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SLIDE_TYPE_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {slideType === 'program_progress' && (
                <div className="space-y-2">
                  <Label>Program</Label>
                  <Select value={slideProgramId} onValueChange={(v) => setSlideProgramId(v ?? '')}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Pilih program" /></SelectTrigger>
                    <SelectContent>
                      {programs.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {slideType === 'media' && (
                <>
                  <div className="space-y-2">
                    <Label>File (gambar/video)</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        accept="image/*,video/mp4,video/webm"
                        onChange={(e) => {
                          setSlideFile(e.target.files?.[0] ?? null);
                          setSlideMediaUrl(null);
                        }}
                      />
                      <span className="text-xs" style={{ color: '#5B635C' }}>atau</span>
                      <FilePicker
                        accept="image/*,video/mp4,video/webm"
                        fileType="media"
                        label="Pilih dari file yang ada"
                        onSelect={(url) => {
                          setSlideMediaUrl(url);
                          setSlideFile(null);
                        }}
                      />
                    </div>
                    {slideMediaUrl && (
                      <p className="text-xs" style={{ color: '#5B635C' }}>
                        Dipilih: {decodeURIComponent(slideMediaUrl.replace(/^\/api\/files\//, ''))}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Label (opsional)</Label>
                    <Input placeholder="mis. QRIS Donasi Pembangunan" value={slideLabel} onChange={(e) => setSlideLabel(e.target.value)} />
                  </div>
                  <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: '#E4E2D9' }}>
                    <div className="flex items-center justify-between">
                      <Label>Atur jam tayang manual</Label>
                      <Switch checked={slideScheduleEnabled} onCheckedChange={setSlideScheduleEnabled} />
                    </div>
                    {slideScheduleEnabled ? (
                      <div className="flex items-center gap-2">
                        <Input type="time" className="w-32" value={slideStartTime} onChange={(e) => setSlideStartTime(e.target.value)} />
                        <span className="text-sm" style={{ color: '#5B635C' }}>sampai</span>
                        <Input type="time" className="w-32" value={slideEndTime} onChange={(e) => setSlideEndTime(e.target.value)} />
                      </div>
                    ) : (
                      <p className="text-xs" style={{ color: '#5B635C' }}>Tidak diatur — slide tampil kapan saja selama aktif.</p>
                    )}
                  </div>
                </>
              )}
              {slideType === 'announcement' && (
                <div className="space-y-2">
                  <Label>Teks pengumuman</Label>
                  <Textarea value={slideAnnouncement} onChange={(e) => setSlideAnnouncement(e.target.value)} rows={2} />
                </div>
              )}
              <div className="space-y-2">
                <Label>Durasi (detik)</Label>
                <Input inputMode="numeric" value={slideDuration} onChange={(e) => setSlideDuration(e.target.value.replace(/[^0-9]/g, ''))} />
              </div>
              <Button className="w-full" style={{ background: '#14532D' }} disabled={addingSlide} onClick={addSlide}>
                {addingSlide ? 'Menyimpan...' : '+ Tambah slide'}
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {slides.map((s, i) => (
              <Card key={s.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
                <CardContent className="space-y-3 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p style={{ color: '#1A1D1A' }}>{SLIDE_TYPE_LABEL[s.type]}{s.label ? ` — ${s.label}` : ''}</p>
                      <p className="text-xs" style={{ color: '#5B635C' }}>
                        {s.type === 'media' ? (s.mediaType === 'video' ? 'Video' : 'Gambar') : `Durasi ${s.durationSeconds}s`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" disabled={i === 0} onClick={() => moveSlide(i, -1)}>↑</Button>
                      <Button variant="outline" size="sm" disabled={i === slides.length - 1} onClick={() => moveSlide(i, 1)}>↓</Button>
                      <Switch checked={s.isActive} onCheckedChange={(v) => toggleSlide(s.id, v)} />
                      <Button variant="outline" size="sm" onClick={() => deleteSlide(s.id)}>Hapus</Button>
                    </div>
                  </div>
                  {s.type === 'media' && (
                    <div className="flex items-center gap-3 border-t pt-3" style={{ borderColor: '#E4E2D9' }}>
                      <Label className="shrink-0 text-xs">Jam tayang manual</Label>
                      <Switch checked={s.scheduleEnabled} onCheckedChange={(v) => updateSlideSchedule(s.id, { scheduleEnabled: v })} />
                      {s.scheduleEnabled ? (
                        <div className="flex items-center gap-2">
                          <Input type="time" className="w-32" value={s.startTime ?? '18:00'} onChange={(e) => updateSlideSchedule(s.id, { startTime: e.target.value })} />
                          <span className="text-xs" style={{ color: '#5B635C' }}>sampai</span>
                          <Input type="time" className="w-32" value={s.endTime ?? '20:00'} onChange={(e) => updateSlideSchedule(s.id, { endTime: e.target.value })} />
                        </div>
                      ) : (
                        <p className="text-xs" style={{ color: '#5B635C' }}>Tampil kapan saja selama aktif</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
            {slides.length === 0 && <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada slide.</p>}
          </div>
        </TabsContent>

        <TabsContent value="pengaturan" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Teks berjalan INFO</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {([
                ['fund_summary', 'Ringkasan saldo per pos dana'],
                ['last_friday_infaq', 'Infaq Jumat terakhir'],
                ['custom', 'Teks bebas'],
              ] as const).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm" style={{ color: '#1A1D1A' }}>
                  <input type="radio" name="tickerMode" checked={tickerMode === value} onChange={() => setTickerMode(value)} />
                  {label}
                </label>
              ))}
              {tickerMode === 'custom' && (
                <Textarea value={tickerCustomText} onChange={(e) => setTickerCustomText(e.target.value)} rows={2} placeholder="Teks bebas untuk ticker INFO" />
              )}
              <div className="space-y-2">
                <Label>Jeda ambil data TV (detik)</Label>
                <Input inputMode="numeric" value={refreshSeconds} onChange={(e) => setRefreshSeconds(Number(e.target.value.replace(/[^0-9]/g, '')) || 60)} />
              </div>
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Privasi</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Tampilkan rincian pengeluaran</Label>
                <Switch checked={showExpenseDetail} onCheckedChange={setShowExpenseDetail} />
              </div>
              <p className="text-xs" style={{ color: '#5B635C' }}>
                Selalu aktif: hanya transaksi yang sudah disetujui yang tampil di TV. Nama donatur hanya tampil jika donatur mengizinkan.
              </p>
            </CardContent>
          </Card>

          <Button style={{ background: '#14532D' }} onClick={saveSettings}>Simpan pengaturan</Button>
        </TabsContent>

        <TabsContent value="konten" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Tambah konten</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label>Kategori</Label>
                <Select value={tickerCategory} onValueChange={(v) => setTickerCategory(v as TickerCategory)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TICKER_CATEGORY_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Teks Arab (opsional)</Label>
                <Textarea value={tickerArabic} onChange={(e) => setTickerArabic(e.target.value)} rows={2} dir="rtl" />
              </div>
              <div className="space-y-2">
                <Label>Teks Latin (opsional)</Label>
                <Textarea value={tickerLatin} onChange={(e) => setTickerLatin(e.target.value)} rows={2} />
              </div>
              <div className="space-y-2">
                <Label>Terjemahan / isi teks (opsional)</Label>
                <Textarea value={tickerTranslation} onChange={(e) => setTickerTranslation(e.target.value)} rows={2} />
              </div>
              <p className="text-xs" style={{ color: '#5B635C' }}>Isi minimal salah satu dari ketiganya.</p>
              <Button className="w-full" style={{ background: '#14532D' }} onClick={addTicker}>+ Tambah konten</Button>
            </CardContent>
          </Card>

          {(Object.keys(TICKER_CATEGORY_LABEL) as TickerCategory[]).map((cat) => (
            <Card key={cat} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardHeader><CardTitle className="text-base">{TICKER_CATEGORY_LABEL[cat]}</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {tickers.filter((t) => t.category === cat).map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm" style={{ borderColor: '#E4E2D9' }}>
                    <p style={{ color: '#1A1D1A' }}>{t.translation || t.latinText || t.arabicText}</p>
                    <div className="flex items-center gap-2">
                      <Switch checked={t.isActive} onCheckedChange={(v) => toggleTicker(t.id, v)} />
                      <Button variant="outline" size="sm" onClick={() => deleteTicker(t.id)}>Hapus</Button>
                    </div>
                  </div>
                ))}
                {tickers.filter((t) => t.category === cat).length === 0 && (
                  <p className="text-xs" style={{ color: '#5B635C' }}>Belum ada.</p>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="tema" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Tema Lengkap (10 Tema)</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label>Layout (kalau bukan salah satu tema di bawah)</Label>
                <Select value={theme.layoutStyle} onValueChange={(v) => setTheme({ ...theme, layoutStyle: v ?? 'classic', themeId: 'custom' })}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(LAYOUT_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(Object.keys(THEME_CATEGORY_LABELS) as ThemeCategory[]).map((cat) => (
                <div key={cat} className="space-y-2">
                  <Label>{THEME_CATEGORY_LABELS[cat]}</Label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {THEME_TOKENS.filter((t) => t.category === cat).map((t) => {
                      const active = theme.layoutStyle === 'themed' && theme.themeId === t.id;
                      return (
                        <button
                          type="button"
                          key={t.id}
                          onClick={() => applyThemeToken(t.id)}
                          className="flex items-center gap-2 rounded-lg border p-2 text-left text-xs"
                          style={active ? { borderColor: '#14532D', background: '#DCEFE3' } : { borderColor: '#E4E2D9' }}
                        >
                          <span className="flex h-7 w-7 shrink-0 overflow-hidden rounded-md border border-black/10">
                            <span style={{ background: t.bg, width: '50%', height: '100%' }} />
                            <span style={{ background: t.accent, width: '50%', height: '100%' }} />
                          </span>
                          <span className="min-w-0 truncate">{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Background &amp; Jam</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label>Jenis Background</Label>
                <Select value={theme.backgroundType} onValueChange={(v) => setTheme({ ...theme, backgroundType: v as 'color' | 'image' })}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="color">Warna polos</SelectItem>
                    <SelectItem value="image">Gambar</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {theme.backgroundType === 'color' ? (
                <div className="space-y-2">
                  <Label>Warna Background</Label>
                  <Input type="color" value={theme.backgroundColor} onChange={(e) => setTheme({ ...theme, backgroundColor: e.target.value, themeId: 'custom' })} className="h-10 w-20 p-1" />
                </div>
              ) : (
                <div className="space-y-2">
                  {theme.backgroundImages.map((url, i) => (
                    <div key={i} className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {url && <img src={url} alt="Preview" className="h-12 w-20 shrink-0 rounded-md object-cover" />}
                      <FilePicker accept="image/*" fileType="image" label="Ganti" onSelect={(u) => {
                        const next = [...theme.backgroundImages]; next[i] = u; setTheme({ ...theme, backgroundImages: next });
                      }} />
                      <Button type="button" variant="ghost" size="sm" onClick={() => setTheme({ ...theme, backgroundImages: theme.backgroundImages.filter((_, idx) => idx !== i) })}>Hapus</Button>
                    </div>
                  ))}
                  <FilePicker accept="image/*" fileType="image" label="Tambah gambar" onSelect={(u) => setTheme({ ...theme, backgroundImages: [...theme.backgroundImages, u] })} />
                  {theme.backgroundImages.length > 1 && (
                    <div className="space-y-1">
                      <Label className="text-xs">Durasi tiap gambar (detik)</Label>
                      <Input type="number" min={3} className="w-24" value={theme.backgroundSlideshowIntervalSec} onChange={(e) => setTheme({ ...theme, backgroundSlideshowIntervalSec: parseInt(e.target.value) || 15 })} />
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label>Gaya Jam</Label>
                <Select value={theme.clockStyle} onValueChange={(v) => setTheme({ ...theme, clockStyle: v as 'digital' | 'analog' })}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="digital">Digital</SelectItem>
                    <SelectItem value="analog">Analog</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Warna Aksen</Label>
                <Input type="color" value={theme.accentColor} onChange={(e) => setTheme({ ...theme, accentColor: e.target.value, themeId: 'custom' })} className="h-10 w-20 p-1" />
              </div>
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Ukuran Font</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Input type="text" inputMode="numeric" className="w-24" value={fontScaleText}
                  onChange={(e) => setFontScaleText(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => commitScale(fontScaleText, setFontScaleText, 'fontScale', 25, 200)} />
                <span className="text-sm" style={{ color: '#5B635C' }}>% skala semua teks</span>
              </div>
              <div className="flex items-center gap-3">
                <Input type="text" inputMode="numeric" className="w-24" value={prayerScaleText}
                  onChange={(e) => setPrayerScaleText(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => commitScale(prayerScaleText, setPrayerScaleText, 'prayerTimesScale', 25, 300)} />
                <span className="text-sm" style={{ color: '#5B635C' }}>% skala kartu jadwal sholat</span>
              </div>
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Kepengurusan, Kajian &amp; Kas</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Tampilkan Kas Masjid (layout klasik/kertas saja)</Label>
                <Switch checked={theme.kasEnabled} onCheckedChange={(v) => setTheme({ ...theme, kasEnabled: v })} />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Tampilkan Kepengurusan Masjid</Label>
                  <Switch checked={theme.kepengurusanEnabled} onCheckedChange={(v) => setTheme({ ...theme, kepengurusanEnabled: v })} />
                </div>
                <p className="text-xs" style={{ color: '#5B635C' }}>Ikut bergilir di Slide bersama konten lain.</p>
                {theme.kepengurusanEnabled && (
                  <>
                    <Select value={theme.committeeDisplayStyle} onValueChange={(v) => setTheme({ ...theme, committeeDisplayStyle: v as 'table' | 'chart' })}>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="table">Tampilan tabel (daftar nama)</SelectItem>
                        <SelectItem value="chart">Tampilan bagan struktur organisasi</SelectItem>
                      </SelectContent>
                    </Select>
                    {theme.committeeDisplayStyle === 'chart' && (
                      <p className="text-xs" style={{ color: '#5B635C' }}>
                        Atur jenjang tiap orang (Ketua, Wakil, Seksi, dst.) di menu Kepengurusan Masjid, kolom &quot;Tingkat&quot;.
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Tampilkan Jadwal Kajian</Label>
                  <Switch checked={theme.kajianEnabled} onCheckedChange={(v) => setTheme({ ...theme, kajianEnabled: v })} />
                </div>
                <p className="text-xs" style={{ color: '#5B635C' }}>Ikut bergilir di Slide bersama konten lain.</p>
              </div>
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Konten Lain di TV</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Ticker Info bawah</Label>
                <p className="text-xs" style={{ color: '#5B635C' }}>
                  Pilih kategori mana yang tampil — atau cuma satu kategori saja, atau matikan total. Khusus Tema
                  Lengkap: Hadits/Doa/Niat tampil di Kartu Hadits (atas), Pengumuman tampil di ticker paling
                  bawah (terpisah, tidak bercampur).
                </p>
                <Select
                  value={theme.tickerInfoMode}
                  onValueChange={(v) => setTheme({ ...theme, tickerInfoMode: v as ThemeState['tickerInfoMode'] })}
                >
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua (Hadits+Doa+Niat+Pengumuman bergilir)</SelectItem>
                    <SelectItem value="hadits">Hanya Hadits</SelectItem>
                    <SelectItem value="doa">Hanya Doa</SelectItem>
                    <SelectItem value="niat">Hanya Niat</SelectItem>
                    <SelectItem value="pengumuman">Hanya Pengumuman</SelectItem>
                    <SelectItem value="none">Tidak ada (dimatikan)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Hadits fullscreen setelah adzan</Label>
                  <p className="text-xs" style={{ color: '#5B635C' }}>Muncul penuh layar ~45 detik tiap habis adzan.</p>
                </div>
                <Switch checked={theme.haditsFullscreenEnabled} onCheckedChange={(v) => setTheme({ ...theme, haditsFullscreenEnabled: v })} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Notice &quot;Harap Tenang&quot; sebelum iqomah</Label>
                  <p className="text-xs" style={{ color: '#5B635C' }}>Pesan fullscreen pas hitung mundur iqomah (durasi diatur di bawah).</p>
                </div>
                <Switch checked={theme.silentNoticeEnabled} onCheckedChange={(v) => setTheme({ ...theme, silentNoticeEnabled: v })} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Badge hitung mundur PHBI</Label>
                  <p className="text-xs" style={{ color: '#5B635C' }}>Info hari besar Islam mendekat (mis. &quot;-3 Hari&quot;).</p>
                </div>
                <Switch checked={theme.phbiEnabled} onCheckedChange={(v) => setTheme({ ...theme, phbiEnabled: v })} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Banner petugas Jumat</Label>
                  <p className="text-xs" style={{ color: '#5B635C' }}>Kartu Khatib/Muroqi/Muadzin hari ini (khusus hari Jumat).</p>
                </div>
                <Switch checked={theme.fridayBannerEnabled} onCheckedChange={(v) => setTheme({ ...theme, fridayBannerEnabled: v })} />
              </div>
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Pemberitahuan Harap Tenang</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label>Judul besar</Label>
                <Input value={theme.silentNoticeTitle} onChange={(e) => setTheme({ ...theme, silentNoticeTitle: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Pesan</Label>
                <Textarea value={theme.silentNoticeMessage} onChange={(e) => setTheme({ ...theme, silentNoticeMessage: e.target.value.slice(0, 500) })} rows={2} />
              </div>
              <div className="space-y-2">
                <Label>Durasi tampil (detik)</Label>
                <Input type="number" min={10} className="w-24" value={theme.silentNoticeDurationSec} onChange={(e) => setTheme({ ...theme, silentNoticeDurationSec: parseInt(e.target.value) || 90 })} />
              </div>
            </CardContent>
          </Card>

          <Button style={{ background: '#14532D' }} disabled={savingTheme} onClick={saveTheme}>
            {savingTheme ? 'Menyimpan...' : 'Simpan tema'}
          </Button>
        </TabsContent>

        <TabsContent value="suara" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Suara Iqomah</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Label>Beep saat hitung mundur iqomah selesai</Label>
              <p className="text-xs" style={{ color: '#5B635C' }}>Kosongkan untuk pakai beep bawaan.</p>
              <div className="flex flex-wrap gap-2">
                <FilePicker accept="audio/*" fileType="audio" label="Pilih file suara" onSelect={(url) => setTheme({ ...theme, iqomahBeepUrl: url })} />
                {theme.iqomahBeepUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setTheme({ ...theme, iqomahBeepUrl: '' })}>Pakai beep bawaan</Button>
                )}
                <Button type="button" variant="outline" size="sm" onClick={() => previewSound(theme.iqomahBeepUrl)}>Coba suara</Button>
              </div>
            </CardContent>
          </Card>

          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Suara Adzan</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: '#E4E2D9' }}>
                <Label>Suara Default (dipakai saat mode &quot;Otomatis&quot;)</Label>
                <div className="flex flex-wrap gap-2">
                  <FilePicker accept="audio/*" fileType="audio" label="Pilih file suara" onSelect={(url) => setTheme({ ...theme, adzanDefaultSoundUrl: url })} />
                  {theme.adzanDefaultSoundUrl && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setTheme({ ...theme, adzanDefaultSoundUrl: '' })}>Pakai beep bawaan</Button>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={() => previewSound(theme.adzanDefaultSoundUrl)}>Coba suara</Button>
                </div>
              </div>

              {PRAYER_SOUND_ORDER.map((prayer) => {
                const setting = theme.adzanSoundByPrayer[prayer] ?? { mode: 'off', url: '' };
                return (
                  <div key={prayer} className="space-y-2 rounded-lg border p-3" style={{ borderColor: '#E4E2D9' }}>
                    <div className="flex items-center justify-between">
                      <Label>{PRAYER_LABEL[prayer]}</Label>
                      <Select value={setting.mode} onValueChange={(v) => setPrayerSoundMode(prayer, v as AdzanSound['mode'])}>
                        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Otomatis</SelectItem>
                          <SelectItem value="off">Nonaktif</SelectItem>
                          <SelectItem value="custom">Kustom</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {setting.mode === 'custom' && (
                      <div className="flex flex-wrap gap-2">
                        <FilePicker accept="audio/*" fileType="audio" label="Pilih file suara" onSelect={(url) => setPrayerSoundUrl(prayer, url)} />
                        <Button type="button" variant="outline" size="sm" onClick={() => previewSound(setting.url)}>Coba suara</Button>
                      </div>
                    )}
                  </div>
                );
              })}
              <Button style={{ background: '#14532D' }} disabled={savingTheme} onClick={saveTheme}>
                {savingTheme ? 'Menyimpan...' : 'Simpan suara'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
