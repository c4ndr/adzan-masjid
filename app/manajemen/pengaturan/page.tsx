'use client';

import { useEffect, useState } from 'react';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { FilePicker } from '@/components/file-picker';
import { toast } from 'sonner';

interface MosqueProfile {
  id: string;
  name: string;
  address: string;
  logoPath: string | null;
  timezone: string;
  approvalThreshold: number;
  qrisImagePath: string | null;
}

export default function PengaturanMasjidPage() {
  const { memberships } = useManajemenAuth();
  const mosqueId = (memberships.find((m) => m.role === 'chair') ?? memberships[0])?.mosqueId;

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
    </div>
  );
}
