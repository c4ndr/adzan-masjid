'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CctvLiveTile } from '@/components/manajemen/cctv-live-tile';
import { toast } from 'sonner';

interface CameraItem {
  id: string;
  name: string;
  streamKey: string;
  isActive: boolean;
  includeInSlideRotation: boolean;
  durationSeconds: number;
  sortOrder: number;
}

export default function CctvPage() {
  const { mosqueId, can } = useActiveMembership();

  const [cameras, setCameras] = useState<CameraItem[]>([]);
  const [name, setName] = useState('');
  const [rtspUrl, setRtspUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [enlargedCamera, setEnlargedCamera] = useState<CameraItem | null>(null);

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/cctv-cameras?mosqueId=${mosqueId}`)
      .then((r) => r.json())
      .then((d) => setCameras(d.cameras ?? []));
  }

  useEffect(load, [mosqueId]);

  async function addCamera() {
    if (!mosqueId || !name.trim() || !rtspUrl.trim()) {
      return toast.error('Nama dan RTSP URL wajib diisi');
    }
    setAdding(true);
    try {
      const res = await fetch('/api/manajemen/cctv-cameras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mosqueId, name: name.trim(), rtspUrl: rtspUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah kamera');
      if (data.relayWarning) toast.warning(`Kamera tersimpan, tapi relay belum siap: ${data.relayWarning}`);
      else toast.success('Kamera ditambahkan');
      setName('');
      setRtspUrl('');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah kamera');
    } finally {
      setAdding(false);
    }
  }

  async function patchCamera(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/manajemen/cctv-cameras/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return toast.error(data?.error || 'Gagal mengubah kamera');
    if (data?.relayWarning) toast.warning(`Tersimpan, tapi relay belum siap: ${data.relayWarning}`);
    load();
  }

  async function moveCamera(index: number, direction: -1 | 1) {
    const target = cameras[index + direction];
    const current = cameras[index];
    if (!target) return;
    await Promise.all([
      patchCamera(current.id, { sortOrder: target.sortOrder }),
      patchCamera(target.id, { sortOrder: current.sortOrder }),
    ]);
  }

  async function deleteCamera(id: string, camName: string) {
    if (!confirm(`Hapus kamera "${camName}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    const res = await fetch(`/api/manajemen/cctv-cameras/${id}`, { method: 'DELETE' });
    if (!res.ok) return toast.error('Gagal menghapus kamera');
    load();
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('manageCctv')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mengelola CCTV.</p>;
  }

  const activeCameras = cameras.filter((c) => c.isActive);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>CCTV</h1>
        <p style={{ color: '#5B635C' }}>
          Pantau kamera CCTV masjid, dan opsional tampilkan bergilir di layar TV bersama jadwal sholat.
        </p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader><CardTitle className="text-base">Monitoring langsung</CardTitle></CardHeader>
        <CardContent>
          {activeCameras.length === 0 ? (
            <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada kamera aktif.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeCameras.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setEnlargedCamera(c)}
                  className="cursor-pointer rounded-xl text-left transition-opacity hover:opacity-90"
                  aria-label={`Perbesar ${c.name}`}
                >
                  <CctvLiveTile cameraId={c.id} name={c.name} />
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={enlargedCamera !== null} onOpenChange={(open) => !open && setEnlargedCamera(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogTitle>{enlargedCamera?.name}</DialogTitle>
          {enlargedCamera && <CctvLiveTile key={enlargedCamera.id} cameraId={enlargedCamera.id} name={enlargedCamera.name} />}
        </DialogContent>
      </Dialog>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader><CardTitle className="text-base">Tambah kamera</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Nama kamera</Label>
            <Input placeholder="mis. Pintu Depan" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>RTSP URL</Label>
            <Input
              placeholder="rtsp://user:password@192.168.x.x:554/..."
              value={rtspUrl}
              onChange={(e) => setRtspUrl(e.target.value)}
            />
            <p className="text-xs" style={{ color: '#5B635C' }}>
              Dapatkan dari menu Network/RTSP di web admin DVR. URL ini dienkripsi sebelum disimpan.
            </p>
          </div>
          <Button className="w-full" style={{ background: '#14532D' }} disabled={adding} onClick={addCamera}>
            {adding ? 'Menyimpan...' : '+ Tambah kamera'}
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {cameras.map((c, i) => (
          <Card key={c.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardContent className="space-y-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p style={{ color: '#1A1D1A' }}>{c.name}</p>
                  <p className="text-xs" style={{ color: '#5B635C' }}>{c.isActive ? 'Aktif' : 'Nonaktif'}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="sm" disabled={i === 0} onClick={() => moveCamera(i, -1)}>↑</Button>
                  <Button variant="outline" size="sm" disabled={i === cameras.length - 1} onClick={() => moveCamera(i, 1)}>↓</Button>
                  <Switch checked={c.isActive} onCheckedChange={(v) => patchCamera(c.id, { isActive: v })} />
                  <Button variant="outline" size="sm" onClick={() => deleteCamera(c.id, c.name)} style={{ color: '#9B2C1F' }}>
                    Hapus
                  </Button>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t pt-3" style={{ borderColor: '#E4E2D9' }}>
                <Label className="shrink-0 text-xs">Sertakan di slide TV</Label>
                <Switch
                  checked={c.includeInSlideRotation}
                  onCheckedChange={(v) => patchCamera(c.id, { includeInSlideRotation: v })}
                />
                {c.includeInSlideRotation && (
                  <div className="flex items-center gap-2">
                    <Label className="text-xs">Durasi (detik)</Label>
                    <Input
                      className="w-20"
                      inputMode="numeric"
                      value={c.durationSeconds}
                      onChange={(e) => {
                        const n = Number(e.target.value.replace(/[^0-9]/g, ''));
                        if (Number.isFinite(n) && n > 0) patchCamera(c.id, { durationSeconds: n });
                      }}
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
        {cameras.length === 0 && <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada kamera.</p>}
      </div>
    </div>
  );
}
