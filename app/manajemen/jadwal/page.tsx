'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

type DutyType = 'friday_khatib' | 'imam' | 'muadzin' | 'muroqi' | 'study';
interface DutyItem {
  id: string;
  type: DutyType;
  date: string;
  time: string | null;
  personName: string;
  title: string | null;
  notes: string | null;
}

const TYPE_LABEL: Record<DutyType, string> = {
  friday_khatib: 'Khatib Jumat',
  imam: 'Imam',
  muadzin: 'Muadzin',
  // Fase 5 unifikasi: pindahan "Petugas Jumat" lama (/admin/jumat, sekarang dihapus) — field
  // "muroqi" tidak ada di 4 tipe PRD asli, ditambah Fase 3 supaya data lama tidak hilang.
  muroqi: 'Muroqi',
  study: 'Kajian',
};

const DAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

function toISODate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function mondayOf(d: Date): Date {
  const day = d.getDay(); // 0=Minggu .. 6=Sabtu
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function addDays(d: Date, n: number) {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}

export default function JadwalPetugasPage() {
  const { mosqueId, can } = useActiveMembership();
  const canManage = can('manageDutySchedules');

  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [schedules, setSchedules] = useState<DutyItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [type, setType] = useState<DutyType>('friday_khatib');
  const [date, setDate] = useState(toISODate(new Date()));
  const [time, setTime] = useState('');
  const [personName, setPersonName] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const weekEnd = addDays(weekStart, 6);

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/duty-schedules?mosqueId=${mosqueId}&from=${toISODate(weekStart)}&to=${toISODate(weekEnd)}`)
      .then((r) => r.json())
      .then((d) => setSchedules(d.schedules ?? []));
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [mosqueId, weekStart]);

  function resetForm() {
    setType('friday_khatib'); setDate(toISODate(new Date())); setTime(''); setPersonName(''); setTitle(''); setNotes('');
    setEditingId(null); setShowForm(false);
  }

  function startEdit(item: DutyItem) {
    setEditingId(item.id);
    setType(item.type);
    setDate(item.date);
    setTime(item.time ?? '');
    setPersonName(item.personName);
    setTitle(item.title ?? '');
    setNotes(item.notes ?? '');
    setShowForm(true);
  }

  async function submit() {
    if (!mosqueId || !personName.trim() || !date) {
      toast.error('Lengkapi nama petugas dan tanggal');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        mosqueId,
        type,
        date,
        time: time.trim() || null,
        personName: personName.trim(),
        title: type === 'study' ? title.trim() || null : null,
        notes: notes.trim() || null,
      };
      const res = await fetch(
        editingId ? `/api/manajemen/duty-schedules/${editingId}` : '/api/manajemen/duty-schedules',
        { method: editingId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan jadwal');
      toast.success(editingId ? 'Jadwal diubah' : 'Jadwal ditambahkan');
      resetForm();
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan jadwal');
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(id: string) {
    const res = await fetch(`/api/manajemen/duty-schedules/${id}`, { method: 'DELETE' });
    if (!res.ok) return toast.error('Gagal menghapus jadwal');
    toast.success('Jadwal dihapus');
    load();
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Jadwal Petugas</h1>
          <p style={{ color: '#5B635C' }}>Khatib Jumat, imam, muadzin, dan kajian per pekan.</p>
        </div>
        {canManage && (
          <Button style={{ background: '#14532D' }} onClick={() => (showForm ? resetForm() : setShowForm(true))}>
            {showForm ? 'Tutup' : '+ Tambah jadwal'}
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between rounded-md border p-2" style={{ borderColor: '#E4E2D9' }}>
        <Button variant="outline" size="sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>← Pekan lalu</Button>
        <p className="text-sm" style={{ color: '#1A1D1A' }}>
          {weekStart.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} – {weekEnd.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
        <Button variant="outline" size="sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>Pekan depan →</Button>
      </div>

      {showForm && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardHeader><CardTitle className="text-base">{editingId ? 'Ubah jadwal' : 'Jadwal baru'}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Jenis petugas</Label>
                <Select value={type} onValueChange={(v) => setType(v as DutyType)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPE_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tanggal</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Jam (opsional)</Label>
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Nama petugas</Label>
                <Input value={personName} onChange={(e) => setPersonName(e.target.value)} />
              </div>
            </div>
            {type === 'study' && (
              <div className="space-y-2">
                <Label>Judul kajian</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
            )}
            <div className="space-y-2">
              <Label>Catatan (opsional)</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </div>
            <Button className="w-full" style={{ background: '#14532D' }} disabled={submitting} onClick={submit}>
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Simpan jadwal'}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {days.map((day, i) => {
          const iso = toISODate(day);
          const entries = schedules.filter((s) => s.date === iso);
          return (
            <Card key={iso} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="space-y-2 py-4">
                <p className="font-medium" style={{ color: day.getDay() === 5 ? '#14532D' : '#1A1D1A' }}>
                  {DAY_NAMES[i]}, {day.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}
                </p>
                {entries.length === 0 && <p className="text-xs" style={{ color: '#5B635C' }}>Belum dijadwalkan.</p>}
                {entries.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm" style={{ borderColor: '#E4E2D9' }}>
                    <div>
                      <span className="font-medium" style={{ color: '#1A1D1A' }}>{TYPE_LABEL[e.type]}</span>
                      {e.title ? ` — ${e.title}` : ''} · {e.personName}
                      {e.time ? ` · ${e.time}` : ''}
                    </div>
                    {canManage && (
                      <div className="flex gap-1">
                        <Button variant="outline" size="sm" onClick={() => startEdit(e)}>Ubah</Button>
                        <Button variant="outline" size="sm" onClick={() => remove(e.id)}>Hapus</Button>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
