'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Label } from '@/components/ui/label';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';


interface Fund { id: string; name: string; type: 'operational' | 'restricted'; isActive: boolean; balance: string }
interface Category { id: string; direction: 'in' | 'out'; name: string; isActive: boolean }

export default function PosDanaPage() {
  const { mosqueId, can } = useActiveMembership();

  const [funds, setFunds] = useState<Fund[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [fundName, setFundName] = useState('');
  const [fundType, setFundType] = useState<'operational' | 'restricted'>('operational');
  const [categoryName, setCategoryName] = useState('');
  const [categoryDirection, setCategoryDirection] = useState<'in' | 'out'>('in');
  const [deleteFundId, setDeleteFundId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  function load() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/funds?mosqueId=${mosqueId}&includeInactive=1`).then((r) => r.json()).then((d) => setFunds(d.funds ?? []));
    fetch(`/api/manajemen/categories?mosqueId=${mosqueId}&includeInactive=1`).then((r) => r.json()).then((d) => setCategories(d.categories ?? []));
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [mosqueId]);

  async function addFund() {
    if (!mosqueId || !fundName.trim()) return;
    const res = await fetch('/api/manajemen/funds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mosqueId, name: fundName.trim(), type: fundType }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || 'Gagal menambah pos dana');
    setFundName('');
    toast.success('Pos dana ditambahkan');
    load();
  }

  async function toggleFund(id: string, isActive: boolean) {
    const res = await fetch(`/api/manajemen/funds/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
    if (!res.ok) return toast.error('Gagal mengubah status pos dana');
    load();
  }

  // Harus sama persis dengan HARD_DELETE_CONFIRM_PHRASE di lib/manajemen/finance.ts.
  const DELETE_CONFIRM_PHRASE = 'HAPUS PERMANEN';

  async function hardDeleteFund(id: string) {
    if (deleteConfirm.trim().toUpperCase() !== DELETE_CONFIRM_PHRASE) return;
    const res = await fetch(`/api/manajemen/funds/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: deleteConfirm.trim() }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || 'Gagal menghapus pos dana');
    toast.success('Pos dana dihapus permanen, termasuk semua transaksi di dalamnya');
    setDeleteFundId(null);
    setDeleteConfirm('');
    load();
  }

  async function addCategory() {
    if (!mosqueId || !categoryName.trim()) return;
    const res = await fetch('/api/manajemen/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mosqueId, name: categoryName.trim(), direction: categoryDirection }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || 'Gagal menambah kategori');
    setCategoryName('');
    toast.success('Kategori ditambahkan');
    load();
  }

  async function toggleCategory(id: string, isActive: boolean) {
    const res = await fetch(`/api/manajemen/categories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
    if (!res.ok) return toast.error('Gagal mengubah status kategori');
    load();
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('manageFundsCategories')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mengelola pos dana & kategori.</p>;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Pos Dana &amp; Kategori</h1>
        <p style={{ color: '#5B635C' }}>
          Pos dana/kategori yang sudah dipakai transaksi normalnya cuma dinonaktifkan (tidak
          dihapus). Ketua punya opsi hapus permanen di bawah tiap pos dana — sekali jalan,
          ikut menghapus semua transaksi di dalamnya.
        </p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader><CardTitle className="text-base">Pos Dana</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input className="flex-1" placeholder="Nama pos dana" value={fundName} onChange={(e) => setFundName(e.target.value)} />
            <Select value={fundType} onValueChange={(v) => setFundType(v as 'operational' | 'restricted')}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="operational">Operasional</SelectItem>
                <SelectItem value="restricted">Terikat</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={addFund} style={{ background: '#14532D' }}>Tambah</Button>
          </div>
          {funds.map((f) => (
            <div key={f.id} className="space-y-2 rounded-md border p-3" style={{ borderColor: '#E4E2D9' }}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p style={{ color: '#1A1D1A' }}>{f.name}</p>
                  <p className="text-xs" style={{ color: '#5B635C' }}>
                    {f.type === 'operational' ? 'Operasional' : 'Terikat'} · Saldo {formatRupiah(f.balance)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={f.isActive} onCheckedChange={(v) => toggleFund(f.id, v)} />
                  {can('hardDeleteFund') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      style={{ color: '#9B2C1F' }}
                      onClick={() => {
                        setDeleteFundId(deleteFundId === f.id ? null : f.id);
                        setDeleteConfirm('');
                      }}
                    >
                      Hapus Permanen
                    </Button>
                  )}
                </div>
              </div>
              {deleteFundId === f.id && (
                <div className="space-y-2 rounded-md p-3" style={{ background: '#FBE4E1' }}>
                  <p className="text-sm" style={{ color: '#9B2C1F' }}>
                    Menghapus pos dana ini SELAMANYA, termasuk semua transaksi di dalamnya — tidak
                    bisa dibatalkan. Ketik <strong>{DELETE_CONFIRM_PHRASE}</strong> untuk mengaktifkan tombol.
                  </p>
                  <Label className="sr-only">Konfirmasi hapus</Label>
                  <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder={DELETE_CONFIRM_PHRASE} />
                  <Button
                    type="button"
                    variant="outline"
                    style={{ color: '#9B2C1F', borderColor: '#9B2C1F' }}
                    disabled={deleteConfirm.trim().toUpperCase() !== DELETE_CONFIRM_PHRASE}
                    onClick={() => hardDeleteFund(f.id)}
                  >
                    Hapus Pos Dana Ini Permanen
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader><CardTitle className="text-base">Kategori</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input className="flex-1" placeholder="Nama kategori" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />
            <Select value={categoryDirection} onValueChange={(v) => setCategoryDirection(v as 'in' | 'out')}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="in">Pemasukan</SelectItem>
                <SelectItem value="out">Pengeluaran</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={addCategory} style={{ background: '#14532D' }}>Tambah</Button>
          </div>
          {categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 rounded-md border p-3" style={{ borderColor: '#E4E2D9' }}>
              <div>
                <p style={{ color: '#1A1D1A' }}>{c.name}</p>
                <p className="text-xs" style={{ color: '#5B635C' }}>{c.direction === 'in' ? 'Pemasukan' : 'Pengeluaran'}</p>
              </div>
              <Switch checked={c.isActive} onCheckedChange={(v) => toggleCategory(c.id, v)} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
