'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

interface Fund { id: string; name: string; isActive: boolean }
interface Category { id: string; name: string; direction: 'in' | 'out' }
interface ProgramOption { id: string; name: string; status: string }

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function lastFridayStr() {
  const d = new Date();
  const diff = (d.getDay() + 2) % 7; // jarak ke Jumat terakhir (termasuk hari ini kalau Jumat)
  d.setDate(d.getDate() - diff);
  return d.toISOString().slice(0, 10);
}

export default function CatatTransaksiPage() {
  const { mosqueId, can } = useActiveMembership();
  const router = useRouter();
  const canRecordIncome = can('recordIncome');
  const canRecordExpense = can('recordExpense');

  const [funds, setFunds] = useState<Fund[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  // Default ke arah yang memang boleh dipakai perannya — sekretaris cuma boleh pengeluaran.
  const [direction, setDirection] = useState<'in' | 'out'>(canRecordIncome ? 'in' : 'out');
  const [amountText, setAmountText] = useState('');
  const [fundId, setFundId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [programId, setProgramId] = useState('');
  const [trxDate, setTrxDate] = useState(todayStr());
  const [description, setDescription] = useState('');
  const [donorName, setDonorName] = useState('');
  const [donorNamePublic, setDonorNamePublic] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [approvalThreshold, setApprovalThreshold] = useState<number | null>(null);

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/funds?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setFunds(d.funds ?? []));
    // Program yang diarsipkan tidak ditawarkan di form ini — selain itu (termasuk yang sudah
    // "Selesai") tetap boleh dipilih, karena realisasinya masih mungkin dicatat belakangan.
    fetch(`/api/manajemen/programs?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setPrograms(d.programs ?? []));
    fetch(`/api/manajemen/mosque?mosqueId=${mosqueId}`)
      .then((r) => r.json())
      .then((d) => setApprovalThreshold(d.mosque?.approvalThreshold ?? null))
      .catch(() => {});
  }, [mosqueId]);

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/categories?mosqueId=${mosqueId}&direction=${direction}`)
      .then((r) => r.json())
      .then((d) => {
        setCategories(d.categories ?? []);
        setCategoryId('');
      });
  }, [mosqueId, direction]);

  const amount = parseInt(amountText.replace(/[^0-9]/g, ''), 10) || 0;

  function applyShortcutInfaqJumat() {
    const kasUmum = funds.find((f) => f.name === 'Kas Umum');
    const infaqJumat = categories.find((c) => c.name === 'Infaq Jumat');
    setDirection('in');
    setTrxDate(lastFridayStr());
    if (kasUmum) setFundId(kasUmum.id);
    setDescription('Infaq kotak amal Jumat');
    // Kategori "Infaq Jumat" cuma ada di daftar kategori arah "in" — kalau belum ke-load
    // (user baru pindah dari arah "out"), categoryId diisi setelah useEffect direction jalan.
    if (infaqJumat) setCategoryId(infaqJumat.id);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mosqueId || !fundId || !categoryId || !amount || !description.trim()) {
      toast.error('Lengkapi data transaksi');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mosqueId,
          fundId,
          categoryId,
          programId: programId || undefined,
          direction,
          amount,
          trxDate,
          description: description.trim(),
          donorName: direction === 'in' ? donorName.trim() : undefined,
          donorNamePublic: direction === 'in' ? donorNamePublic : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan transaksi');

      if (file && data.canAttach) {
        const formData = new FormData();
        formData.append('file', file);
        const uploadRes = await fetch(`/api/manajemen/transactions/${data.transaction.id}/attachments`, {
          method: 'POST',
          body: formData,
        });
        if (!uploadRes.ok) {
          const uploadErr = await uploadRes.json().catch(() => ({}));
          toast.error(uploadErr.error || 'Transaksi tersimpan, tapi foto bukti gagal diupload');
        }
      }

      toast.success(data.transaction.status === 'pending' ? 'Transaksi dikirim, menunggu persetujuan Ketua' : 'Transaksi tersimpan');
      router.push('/manajemen/keuangan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan transaksi');
    } finally {
      setSubmitting(false);
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!canRecordIncome && !canRecordExpense) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mencatat transaksi.</p>;
  }

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Catat Transaksi</h1>
        <p style={{ color: '#5B635C' }}>Pemasukan atau pengeluaran kas masjid.</p>
      </div>

      {canRecordIncome && (
        <Button type="button" variant="outline" size="sm" onClick={applyShortcutInfaqJumat}>
          Pakai pintasan: Infaq kotak amal Jumat
        </Button>
      )}

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex gap-2">
              {canRecordIncome && (
                <Button
                  type="button"
                  className="flex-1"
                  variant={direction === 'in' ? undefined : 'outline'}
                  style={direction === 'in' ? { background: '#14532D' } : undefined}
                  onClick={() => setDirection('in')}
                >
                  Pemasukan
                </Button>
              )}
              {canRecordExpense && (
                <Button
                  type="button"
                  className="flex-1"
                  variant={direction === 'out' ? undefined : 'outline'}
                  style={direction === 'out' ? { background: '#9B2C1F' } : undefined}
                  onClick={() => setDirection('out')}
                >
                  Pengeluaran
                </Button>
              )}
            </div>

            <div className="space-y-2">
              <Label>Nominal (Rp)</Label>
              <Input
                inputMode="numeric"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="0"
              />
              {amount > 0 && <p className="text-xs" style={{ color: '#5B635C' }}>Rp {amount.toLocaleString('id-ID')}</p>}
              {direction === 'out' && approvalThreshold !== null && amount > approvalThreshold && (
                <p className="rounded-md p-2 text-xs" style={{ background: '#FBF0DC', color: '#7A4B00' }}>
                  Nominal di atas batas — akan dikirim ke Ketua DKM untuk disetujui.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Tanggal</Label>
              <Input type="date" value={trxDate} onChange={(e) => setTrxDate(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label>Pos dana</Label>
              <Select value={fundId} onValueChange={(v) => setFundId(v ?? "")}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Pilih pos dana" /></SelectTrigger>
                <SelectContent>
                  {funds.filter((f) => f.isActive).map((f) => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Kategori</Label>
              <Select value={categoryId} onValueChange={(v) => setCategoryId(v ?? "")}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Pilih kategori" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Program (opsional)</Label>
              <Select value={programId} onValueChange={(v) => setProgramId(v === '_none' ? '' : v ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Tidak terkait program" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">Tidak terkait program</SelectItem>
                  {programs.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Keterangan</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            </div>

            {direction === 'in' && (
              <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: '#E4E2D9' }}>
                <Label>Nama donatur (opsional)</Label>
                <Input value={donorName} onChange={(e) => setDonorName(e.target.value)} />
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Tampilkan nama di publik</Label>
                  <Switch checked={donorNamePublic} onCheckedChange={setDonorNamePublic} />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Foto bukti (opsional)</Label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <Button type="submit" className="w-full" style={{ background: '#14532D' }} disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
