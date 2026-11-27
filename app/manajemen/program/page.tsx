'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

interface Fund { id: string; name: string; isActive: boolean }
interface ProgramItem {
  id: string;
  name: string;
  description: string | null;
  status: 'planning' | 'running' | 'routine' | 'done' | 'archived';
  budget: string;
  fundraisingTarget: string | null;
  picName: string | null;
  startDate: string;
  targetDate: string | null;
  fund: { id: string; name: string };
  realized: string;
  collected: string;
}

const STATUS_LABEL: Record<ProgramItem['status'], string> = {
  planning: 'Perencanaan',
  running: 'Berjalan',
  routine: 'Rutin',
  done: 'Selesai',
  archived: 'Diarsipkan',
};

const STATUS_BADGE: Record<ProgramItem['status'], { background: string; color: string }> = {
  planning: { background: '#FBF0DC', color: '#7A4B00' },
  running: { background: '#DCEFE3', color: '#14532D' },
  routine: { background: '#DCEFE3', color: '#14532D' },
  done: { background: '#DCEFE3', color: '#14532D' },
  archived: { background: '#E4E2D9', color: '#5B635C' },
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function progressPct(used: string, total: string): number {
  const t = Number(total);
  if (t <= 0) return 0;
  return Math.max(0, Math.min(100, (Number(used) / t) * 100));
}

export default function ProgramPage() {
  const { mosqueId, can } = useActiveMembership();

  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fundId, setFundId] = useState('');
  const [budgetText, setBudgetText] = useState('');
  const [fundraisingTargetText, setFundraisingTargetText] = useState('');
  const [picName, setPicName] = useState('');
  const [startDate, setStartDate] = useState(todayStr());
  const [targetDate, setTargetDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/programs?mosqueId=${mosqueId}${showArchived ? '&includeArchived=1' : ''}`)
      .then((r) => r.json())
      .then((d) => setPrograms(d.programs ?? []));
    fetch(`/api/manajemen/funds?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setFunds(d.funds ?? []));
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [mosqueId, showArchived]);

  const activeCount = programs.filter((p) => p.status === 'running' || p.status === 'routine').length;
  const totalBudget = programs.reduce((sum, p) => sum + Number(p.budget), 0);
  const totalRealized = programs.reduce((sum, p) => sum + Number(p.realized), 0);
  const thisYear = new Date().getFullYear();
  const doneThisYear = programs.filter(
    (p) => p.status === 'done' && new Date(p.targetDate ?? p.startDate).getFullYear() === thisYear
  ).length;

  async function addProgram() {
    if (!mosqueId || !name.trim() || !fundId || !budgetText || !startDate) {
      toast.error('Lengkapi nama, pos dana, anggaran, dan tanggal mulai');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/programs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mosqueId,
          name: name.trim(),
          description: description.trim() || null,
          fundId,
          budget: Number(budgetText.replace(/[^0-9]/g, '')),
          fundraisingTarget: fundraisingTargetText ? Number(fundraisingTargetText.replace(/[^0-9]/g, '')) : null,
          picName: picName.trim() || null,
          startDate,
          targetDate: targetDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah program');
      toast.success('Program ditambahkan');
      setName(''); setDescription(''); setFundId(''); setBudgetText(''); setFundraisingTargetText('');
      setPicName(''); setStartDate(todayStr()); setTargetDate(''); setShowForm(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah program');
    } finally {
      setSubmitting(false);
    }
  }

  async function changeStatus(id: string, status: ProgramItem['status']) {
    const res = await fetch(`/api/manajemen/programs/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) return toast.error('Gagal mengubah status program');
    load();
  }

  async function deleteProgram(id: string) {
    const res = await fetch(`/api/manajemen/programs/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(data.error || 'Gagal menghapus program');
    toast.success('Program dihapus');
    load();
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Program &amp; Anggaran</h1>
          <p style={{ color: '#5B635C' }}>Renovasi, kajian, PHBI, qurban, dan kegiatan lain yang punya anggaran sendiri.</p>
        </div>
        {can('managePrograms') && (
          <Button style={{ background: '#14532D' }} onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Tutup' : '+ Tambah program'}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Program aktif</p>
            <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{activeCount}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Total anggaran</p>
            <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{formatRupiah(totalBudget)}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Terpakai</p>
            <p className="text-lg font-semibold" style={{ color: '#9B2C1F' }}>{formatRupiah(totalRealized)}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Selesai tahun ini</p>
            <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{doneThisYear}</p>
          </CardContent>
        </Card>
      </div>

      {showForm && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardHeader><CardTitle className="text-base">Program baru</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label>Nama program</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Renovasi tempat wudhu" />
            </div>
            <div className="space-y-2">
              <Label>Keterangan (opsional)</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            </div>
            <div className="space-y-2">
              <Label>Pos dana</Label>
              <Select value={fundId} onValueChange={(v) => setFundId(v ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Pilih pos dana" /></SelectTrigger>
                <SelectContent>
                  {funds.filter((f) => f.isActive).map((f) => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Anggaran (Rp)</Label>
                <Input inputMode="numeric" value={budgetText} onChange={(e) => setBudgetText(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" />
              </div>
              <div className="space-y-2">
                <Label>Target penggalangan (Rp, opsional)</Label>
                <Input inputMode="numeric" value={fundraisingTargetText} onChange={(e) => setFundraisingTargetText(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Tanggal mulai</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Target waktu (opsional)</Label>
                <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Penanggung jawab (opsional)</Label>
              <Input value={picName} onChange={(e) => setPicName(e.target.value)} />
            </div>
            <Button className="w-full" style={{ background: '#14532D' }} disabled={submitting} onClick={addProgram}>
              {submitting ? 'Menyimpan...' : 'Simpan program'}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center justify-between rounded-md border p-3" style={{ borderColor: '#E4E2D9' }}>
        <Label className="text-sm">Tampilkan program yang diarsipkan</Label>
        <Switch checked={showArchived} onCheckedChange={setShowArchived} />
      </div>

      <div className="space-y-3">
        {programs.length === 0 && <p style={{ color: '#5B635C' }}>Belum ada program.</p>}
        {programs.map((p) => {
          const realizedPct = progressPct(p.realized, p.budget);
          const collectedPct = p.fundraisingTarget ? progressPct(p.collected, p.fundraisingTarget) : null;
          return (
            <Card key={p.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="space-y-3 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium" style={{ color: '#1A1D1A' }}>{p.name}</p>
                    <p className="text-xs" style={{ color: '#5B635C' }}>
                      {p.description ? `${p.description} · ` : ''}
                      {p.targetDate ? `Target ${new Date(p.targetDate).toLocaleDateString('id-ID')}` : `Mulai ${new Date(p.startDate).toLocaleDateString('id-ID')}`}
                    </p>
                  </div>
                  <Badge style={STATUS_BADGE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs" style={{ color: '#5B635C' }}>
                    <span>Realisasi {formatRupiah(p.realized)} / Anggaran {formatRupiah(p.budget)}</span>
                    <span>{realizedPct.toFixed(0)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full" style={{ background: '#E4E2D9' }}>
                    <div className="h-full" style={{ width: `${realizedPct}%`, background: '#9B2C1F' }} />
                  </div>
                </div>

                {collectedPct !== null && (
                  <div>
                    <div className="flex items-center justify-between text-xs" style={{ color: '#5B635C' }}>
                      <span>Terkumpul {formatRupiah(p.collected)} / Target {formatRupiah(p.fundraisingTarget as string)}</span>
                      <span>{collectedPct.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full" style={{ background: '#E4E2D9' }}>
                      <div className="h-full" style={{ width: `${collectedPct}%`, background: '#14532D' }} />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: '#5B635C' }}>
                  <span>Pos dana: {p.fund.name}{p.picName ? ` · PIC: ${p.picName}` : ''}</span>
                  {can('managePrograms') && (
                    <div className="flex items-center gap-2">
                      <Select value={p.status} onValueChange={(v) => changeStatus(p.id, v as ProgramItem['status'])}>
                        <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(STATUS_LABEL).map(([value, label]) => (
                            <SelectItem key={value} value={value}>{label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button variant="outline" size="sm" onClick={() => deleteProgram(p.id)}>Hapus</Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
