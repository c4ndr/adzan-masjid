'use client';

import { useEffect, useState } from 'react';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';

interface AnnouncementItem { id: string; text: string; isActive: boolean; sortOrder: number }
interface CommitteeItem { id: string; name: string; role: string; level: number; sortOrder: number }
interface WeeklyClassItem {
  id: string; name: string; teacher: string | null; dayOfWeek: number; time: string; place: string | null; isActive: boolean;
}

// Indeks 0 = Ahad, sama dengan JS getDay() dan DAYS_OF_WEEK di lib/types.ts.
const DAY_LABELS = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];

export default function KontenTvPage() {
  const { memberships } = useManajemenAuth();
  const mosqueId = (memberships.find((m) => m.role === 'chair') ?? memberships[0])?.mosqueId;

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [committee, setCommittee] = useState<CommitteeItem[]>([]);
  const [classes, setClasses] = useState<WeeklyClassItem[]>([]);

  const [annText, setAnnText] = useState('');
  const [comName, setComName] = useState('');
  const [comRole, setComRole] = useState('');
  const [comLevel, setComLevel] = useState('0');
  const [comOrder, setComOrder] = useState('');
  const [clsName, setClsName] = useState('');
  const [clsTeacher, setClsTeacher] = useState('');
  const [clsDay, setClsDay] = useState('0');
  const [clsTime, setClsTime] = useState('');
  const [clsPlace, setClsPlace] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/announcements?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setAnnouncements(d.announcements ?? []));
    fetch(`/api/manajemen/committee?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setCommittee(d.committee ?? []));
    fetch(`/api/manajemen/weekly-classes?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setClasses(d.classes ?? []));
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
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

  async function addAnnouncement() {
    if (!mosqueId || !annText.trim()) return;
    setBusy(true);
    try {
      await send('/api/manajemen/announcements', 'POST', { mosqueId, text: annText.trim() });
      setAnnText('');
      toast.success('Pengumuman ditambahkan');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah pengumuman');
    } finally {
      setBusy(false);
    }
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

  async function addClass() {
    if (!mosqueId || !clsName.trim() || !clsTime.trim()) return toast.error('Nama kajian dan waktu wajib diisi');
    setBusy(true);
    try {
      await send('/api/manajemen/weekly-classes', 'POST', {
        mosqueId,
        name: clsName.trim(),
        teacher: clsTeacher.trim() || null,
        dayOfWeek: Number(clsDay),
        time: clsTime.trim(),
        place: clsPlace.trim() || null,
      });
      setClsName(''); setClsTeacher(''); setClsTime(''); setClsPlace('');
      toast.success('Jadwal kajian ditambahkan');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah jadwal kajian');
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

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Konten TV</h1>
        <p style={{ color: '#5B635C' }}>Pengumuman, daftar pengurus masjid, dan jadwal kajian rutin yang tampil di layar TV.</p>
      </div>

      <Tabs defaultValue="pengumuman">
        <TabsList>
          <TabsTrigger value="pengumuman">Pengumuman</TabsTrigger>
          <TabsTrigger value="pengurus">Kepengurusan</TabsTrigger>
          <TabsTrigger value="kajian">Jadwal Kajian</TabsTrigger>
        </TabsList>

        <TabsContent value="pengumuman" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Tambah pengumuman</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Textarea placeholder="Tulis pengumuman..." value={annText} onChange={(e) => setAnnText(e.target.value)} rows={3} />
              <Button style={{ background: '#14532D' }} disabled={busy || !annText.trim()} onClick={addAnnouncement}>
                Tambah
              </Button>
            </CardContent>
          </Card>

          {announcements.length === 0 && <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada pengumuman.</p>}
          {announcements.map((a) => (
            <Card key={a.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="flex items-start gap-3 py-4">
                <p className="flex-1 whitespace-pre-wrap text-sm" style={{ color: '#1A1D1A' }}>{a.text}</p>
                <div className="flex shrink-0 items-center gap-2">
                  <Switch checked={a.isActive} onCheckedChange={(v) => patch(`/api/manajemen/announcements/${a.id}`, { isActive: v })} />
                  <Button variant="outline" size="sm" onClick={() => remove(`/api/manajemen/announcements/${a.id}`)}>Hapus</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="pengurus" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Tambah pengurus</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs" style={{ color: '#5B635C' }}>
                Ini daftar nama yang DITAMPILKAN di TV — beda dari menu &quot;Pengurus &amp; Akses&quot; yang mengatur siapa boleh login.
              </p>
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
        </TabsContent>

        <TabsContent value="kajian" className="space-y-3 pt-4">
          <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardHeader><CardTitle className="text-base">Tambah jadwal kajian rutin</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs" style={{ color: '#5B635C' }}>
                Kajian yang berulang tiap pekan. Untuk kajian satu kali di tanggal tertentu, pakai menu Jadwal Petugas.
              </p>
              <div className="space-y-2">
                <Label>Nama kajian</Label>
                <Input placeholder="mis. Kajian Subuh" value={clsName} onChange={(e) => setClsName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Pengisi / Ustadz (opsional)</Label>
                <Input value={clsTeacher} onChange={(e) => setClsTeacher(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Hari</Label>
                  <Select value={clsDay} onValueChange={(v) => setClsDay(v ?? '0')}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DAY_LABELS.map((d, i) => (
                        <SelectItem key={d} value={String(i)}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Waktu</Label>
                  <Input placeholder="mis. Ba'da Subuh / 05.30" value={clsTime} onChange={(e) => setClsTime(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Tempat (opsional)</Label>
                <Input value={clsPlace} onChange={(e) => setClsPlace(e.target.value)} />
              </div>
              <Button style={{ background: '#14532D' }} disabled={busy} onClick={addClass}>Tambah</Button>
            </CardContent>
          </Card>

          {classes.length === 0 && <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada jadwal kajian.</p>}
          {classes.map((k) => (
            <Card key={k.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="flex items-center gap-3 py-3">
                <div className="flex-1">
                  <p className="text-sm font-medium" style={{ color: '#1A1D1A' }}>{k.name}</p>
                  <p className="text-xs" style={{ color: '#5B635C' }}>
                    {DAY_LABELS[k.dayOfWeek] ?? '?'} &middot; {k.time}
                    {k.teacher ? ` · ${k.teacher}` : ''}
                    {k.place ? ` · ${k.place}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Switch checked={k.isActive} onCheckedChange={(v) => patch(`/api/manajemen/weekly-classes/${k.id}`, { isActive: v })} />
                  <Button variant="outline" size="sm" onClick={() => remove(`/api/manajemen/weekly-classes/${k.id}`)}>Hapus</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
