'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FilePicker } from '@/components/file-picker';
import { toast } from 'sonner';

const CALC_METHODS = [
  { id: 20, label: 'Kemenag RI (Indonesia)' },
  { id: 3, label: 'Muslim World League' },
  { id: 2, label: 'ISNA (Amerika Utara)' },
  { id: 4, label: 'Umm Al-Qura, Makkah' },
  { id: 17, label: 'JAKIM (Malaysia)' },
  { id: 11, label: 'Singapura' },
];

interface IqomahDelays { Fajr: number; Dhuhr: number; Asr: number; Maghrib: number; Isha: number }
const IQOMAH_ORDER: { key: keyof IqomahDelays; label: string }[] = [
  { key: 'Fajr', label: 'Subuh' },
  { key: 'Dhuhr', label: 'Dzuhur' },
  { key: 'Asr', label: 'Ashar' },
  { key: 'Maghrib', label: 'Maghrib' },
  { key: 'Isha', label: 'Isya' },
];

interface MosqueProfile {
  id: string;
  name: string;
  address: string;
  logoPath: string | null;
  timezone: string;
  approvalThreshold: number;
  qrisImagePath: string | null;
  latitude: number | null;
  longitude: number | null;
  calcMethod: number;
  iqomahDelays: IqomahDelays;
}

export default function PengaturanMasjidPage() {
  const { mosqueId, can } = useActiveMembership();

  const [form, setForm] = useState<MosqueProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [thresholdText, setThresholdText] = useState('');

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/mosque?mosqueId=${mosqueId}`)
      .then((res) => res.json())
      .then((data) => {
        setForm(data.mosque);
        setThresholdText(String(data.mosque.approvalThreshold));
      })
      .catch(() => toast.error('Gagal memuat data masjid'))
      .finally(() => setLoading(false));
  }, [mosqueId]);

  function useMyLocation() {
    if (!form) return;
    if (!navigator.geolocation) return toast.error('Geolocation tidak didukung browser ini');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm({ ...form, latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        toast.success('Koordinat diisi dari lokasi perangkat ini');
      },
      () => toast.error('Gagal mengambil lokasi')
    );
  }

  async function handleSave() {
    if (!form || !mosqueId) return;
    setSaving(true);
    try {
      const res = await fetch('/api/manajemen/mosque', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mosqueId,
          name: form.name,
          address: form.address,
          logoPath: form.logoPath,
          timezone: form.timezone,
          qrisImagePath: form.qrisImagePath,
          approvalThreshold: parseInt(thresholdText, 10) || form.approvalThreshold,
          latitude: form.latitude,
          longitude: form.longitude,
          calcMethod: form.calcMethod,
          iqomahDelays: form.iqomahDelays,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
      setForm(data.mosque);
      toast.success('Pengaturan masjid disimpan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('mosqueSettings')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mengubah Pengaturan Masjid.</p>;
  }
  if (loading || !form) return <p style={{ color: '#5B635C' }}>Memuat...</p>;

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Pengaturan Masjid</h1>
        <p style={{ color: '#5B635C' }}>Profil masjid untuk laporan, kop PDF, dan batas persetujuan pengeluaran.</p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-2">
            <Label>Logo Masjid</Label>
            {form.logoPath && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logoPath} alt="Logo" className="h-20 w-20 rounded-md border object-contain p-1" />
            )}
            <FilePicker
              accept="image/*"
              fileType="image"
              label="Pilih logo"
              onSelect={(url) => setForm({ ...form, logoPath: url })}
            />
          </div>

          <div className="space-y-2">
            <Label>Nama Masjid</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>

          <div className="space-y-2">
            <Label>Alamat</Label>
            <Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} />
          </div>

          <div className="space-y-2">
            <Label>Zona Waktu</Label>
            <Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
          </div>

          <div className="space-y-2">
            <Label>Batas persetujuan pengeluaran (Rp)</Label>
            <Input
              type="text"
              inputMode="numeric"
              value={thresholdText}
              onChange={(e) => setThresholdText(e.target.value.replace(/[^0-9]/g, ''))}
            />
            <p className="text-xs" style={{ color: '#5B635C' }}>
              Pengeluaran di atas jumlah ini wajib disetujui Ketua.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Gambar QRIS (opsional)</Label>
            {form.qrisImagePath && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.qrisImagePath} alt="QRIS" className="h-24 w-24 rounded-md border object-contain p-1" />
            )}
            <FilePicker
              accept="image/*"
              fileType="image"
              label="Pilih gambar QRIS"
              onSelect={(url) => setForm({ ...form, qrisImagePath: url })}
            />
          </div>

          <Button style={{ background: '#14532D' }} disabled={saving} onClick={handleSave}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </CardContent>
      </Card>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader>
          <CardTitle className="text-base">Lokasi &amp; Jadwal Sholat</CardTitle>
          <CardDescription>Dipakai TV untuk menghitung jadwal sholat &amp; jeda iqomah. Koordinat wajib akurat.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Latitude</Label>
              <Input
                type="number"
                step="any"
                value={form.latitude ?? ''}
                onChange={(e) => setForm({ ...form, latitude: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div className="space-y-2">
              <Label>Longitude</Label>
              <Input
                type="number"
                step="any"
                value={form.longitude ?? ''}
                onChange={(e) => setForm({ ...form, longitude: parseFloat(e.target.value) || 0 })}
              />
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={useMyLocation}>
            Gunakan lokasi perangkat ini
          </Button>
          <div className="space-y-2">
            <Label>Metode Perhitungan</Label>
            <Select value={String(form.calcMethod)} onValueChange={(v) => setForm({ ...form, calcMethod: Number(v) })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CALC_METHODS.map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Jeda Iqomah (menit)</Label>
            <div className="grid grid-cols-5 gap-2">
              {IQOMAH_ORDER.map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs" style={{ color: '#5B635C' }}>{label}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.iqomahDelays[key]}
                    onChange={(e) =>
                      setForm({ ...form, iqomahDelays: { ...form.iqomahDelays, [key]: parseInt(e.target.value) || 0 } })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
          <Button style={{ background: '#14532D' }} disabled={saving} onClick={handleSave}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
