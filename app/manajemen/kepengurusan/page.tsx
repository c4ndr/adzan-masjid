'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OrgChart } from '@/components/display/org-chart';
import { toast } from 'sonner';

interface CommitteeItem { id: string; name: string; role: string; level: number; sortOrder: number }

export default function KepengurusanPage() {
  const { mosqueId, can } = useActiveMembership();

  const [committee, setCommittee] = useState<CommitteeItem[]>([]);
  const [accentColor, setAccentColor] = useState('#22c55e');
  const [committeeDisplayStyle, setCommitteeDisplayStyle] = useState<'table' | 'chart'>('table');
  const [comName, setComName] = useState('');
  const [comRole, setComRole] = useState('');
  const [comLevel, setComLevel] = useState('0');
  const [comOrder, setComOrder] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/committee?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setCommittee(d.committee ?? []));
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [mosqueId]);

  // Cuma buat ambil warna aksen & gaya tampilan TV yang sedang aktif, supaya preview bagan di
  // sini tidak menyesatkan (warna beda / kelihatan padahal TV-nya disetel ke mode tabel).
  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/display-theme?mosqueId=${mosqueId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.theme?.accentColor) setAccentColor(d.theme.accentColor);
        if (d.theme?.committeeDisplayStyle) setCommitteeDisplayStyle(d.theme.committeeDisplayStyle);
      })
      .catch(() => {});
  }, [mosqueId]);

  async function send(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
    return data;
  }

  async function addCommittee() {
    if (!mosqueId || !comName.trim() || !comRole.trim()) return toast.error('Nama dan jabatan wajib diisi');
    setBusy(true);
    try {
      await send('/api/manajemen/committee', 'POST', {
        mosqueId,
        name: comName.trim(),
        role: comRole.trim(),
        level: Number(comLevel) || 0,
        ...(comOrder ? { sortOrder: Number(comOrder) } : {}),
      });
      setComName(''); setComRole(''); setComLevel('0'); setComOrder('');
      toast.success('Pengurus ditambahkan');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah pengurus');
    } finally {
      setBusy(false);
    }
  }

  async function patch(url: string, body: unknown) {
    try {
      await send(url, 'PATCH', body);
      load();
    } catch {
      toast.error('Gagal mengubah');
    }
  }

  async function remove(url: string) {
    try {
      await send(url, 'DELETE');
      toast.success('Dihapus');
      load();
    } catch {
      toast.error('Gagal menghapus');
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('manageTvDisplay')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mengelola Kepengurusan Masjid.</p>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Kepengurusan Masjid</h1>
        <p style={{ color: '#5B635C' }}>
          Daftar nama pengurus yang DITAMPILKAN di TV (tabel atau bagan struktur organisasi) — beda dari menu &quot;Pengurus &amp; Akses&quot; yang mengatur siapa boleh login ke panel ini.
        </p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader>
          <CardTitle className="text-base">Preview bagan struktur organisasi</CardTitle>
          <p className="text-xs" style={{ color: '#5B635C' }}>
            Begini kira-kira tampilan bagan berdasarkan kolom &quot;Tingkat&quot; di bawah — langsung berubah tiap kali Anda tambah/ubah/hapus pengurus.
          </p>
        </CardHeader>
        <CardContent>
          <div className="flex min-h-56 items-center justify-center overflow-x-auto rounded-xl p-6" style={{ background: '#101418' }}>
            {committee.length === 0 ? (
              <p className="text-sm text-white/50">Tambah pengurus dulu di bawah untuk melihat preview-nya di sini.</p>
            ) : (
              <OrgChart items={committee} accentColor={accentColor} />
            )}
          </div>
          {committeeDisplayStyle === 'table' && (
            <p className="mt-2 text-xs" style={{ color: '#B7832B' }}>
              Catatan: TV Anda saat ini disetel ke gaya &quot;Tabel&quot; (bukan bagan) — ubah di Tampilan TV → tab Slide → Kepengurusan, kalau mau tampilan bagan ini yang muncul di TV.
            </p>
          )}
        </CardContent>
      </Card>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader><CardTitle className="text-base">Tambah pengurus</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input value={comName} onChange={(e) => setComName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Jabatan</Label>
              <Input placeholder="mis. Ketua DKM" value={comRole} onChange={(e) => setComRole(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Tingkat (buat bagan struktur)</Label>
              <Input inputMode="numeric" placeholder="0 = paling atas" value={comLevel} onChange={(e) => setComLevel(e.target.value.replace(/[^0-9]/g, ''))} />
              <p className="text-xs" style={{ color: '#5B635C' }}>0 = Ketua (paling atas), 1 = Wakil/Sekretaris/Bendahara, 2 = Seksi, dst.</p>
            </div>
            <div className="space-y-2">
              <Label>Urutan sejajar (opsional)</Label>
              <Input inputMode="numeric" placeholder="otomatis" value={comOrder} onChange={(e) => setComOrder(e.target.value.replace(/[^0-9]/g, ''))} />
              <p className="text-xs" style={{ color: '#5B635C' }}>Posisi kiri-kanan di antara orang dengan tingkat yang sama.</p>
            </div>
          </div>
          <Button style={{ background: '#14532D' }} disabled={busy} onClick={addCommittee}>Tambah</Button>
        </CardContent>
      </Card>

      {committee.length === 0 && <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada data pengurus.</p>}
      {committee.map((c) => (
        <Card key={c.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="flex items-center gap-3 py-3">
            <div className="flex-1">
              <p className="text-sm font-medium" style={{ color: '#1A1D1A' }}>{c.name}</p>
              <p className="text-xs" style={{ color: '#5B635C' }}>{c.role} &middot; urutan {c.sortOrder}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Label className="text-xs" style={{ color: '#5B635C' }}>Tingkat</Label>
              <Input
                className="w-16"
                inputMode="numeric"
                defaultValue={String(c.level)}
                onBlur={(e) => {
                  const v = Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9]/g, '')) || 0));
                  if (v !== c.level) patch(`/api/manajemen/committee/${c.id}`, { level: v });
                }}
              />
            </div>
            <Button variant="outline" size="sm" onClick={() => remove(`/api/manajemen/committee/${c.id}`)}>Hapus</Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
