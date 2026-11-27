'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';

interface AssetItem {
  id: string;
  code: string;
  name: string;
  category: string;
  location: string | null;
  quantity: number;
  unit: string;
  source: 'purchase' | 'waqf' | 'grant';
  value: string | null;
  condition: 'good' | 'needs_service' | 'broken';
  isArchived: boolean;
}
interface WaqfDoc { id: string; title: string; description: string | null; url: string }

const SOURCE_LABEL: Record<AssetItem['source'], string> = { purchase: 'Beli', waqf: 'Wakaf', grant: 'Hibah' };
const CONDITION_LABEL: Record<AssetItem['condition'], string> = { good: 'Baik', needs_service: 'Perlu servis', broken: 'Rusak' };
const CONDITION_BADGE: Record<AssetItem['condition'], { background: string; color: string }> = {
  good: { background: '#DCEFE3', color: '#14532D' },
  needs_service: { background: '#FBF0DC', color: '#7A4B00' },
  broken: { background: '#FBE4E1', color: '#9B2C1F' },
};

async function printQrLabel(code: string) {
  const dataUrl = await QRCode.toDataURL(code, { margin: 1, width: 240 });
  const win = window.open('', '_blank', 'width=320,height=400');
  if (!win) return;
  win.document.write(`
    <html><head><title>Label ${code}</title></head>
    <body style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;font-family:sans-serif;">
      <img src="${dataUrl}" width="200" height="200" />
      <p style="font-size:18px;font-weight:600;margin-top:8px;">${code}</p>
      <script>window.onload = () => window.print();</script>
    </body></html>
  `);
  win.document.close();
}

export default function AsetPage() {
  const { mosqueId, can } = useActiveMembership();
  const canOpenWaqf = can('openWaqfDocuments');
  const canManageAssets = can('manageAssets');

  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [q, setQ] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showWaqf, setShowWaqf] = useState(false);
  const [waqfDocs, setWaqfDocs] = useState<WaqfDoc[]>([]);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('unit');
  const [source, setSource] = useState<AssetItem['source']>('purchase');
  const [valueText, setValueText] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function load() {
    if (!mosqueId) return;
    const query = q ? `&q=${encodeURIComponent(q)}` : '';
    fetch(`/api/manajemen/assets?mosqueId=${mosqueId}${query}`).then((r) => r.json()).then((d) => setAssets(d.assets ?? []));
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [mosqueId, q]);

  function loadWaqf() {
    if (!mosqueId) return;
    fetch(`/api/manajemen/waqf-documents?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setWaqfDocs(d.documents ?? []));
  }

  async function addAsset() {
    if (!mosqueId || !name.trim() || !category.trim() || !unit.trim()) {
      toast.error('Lengkapi nama, kategori, dan satuan');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mosqueId,
          name: name.trim(),
          category: category.trim(),
          location: location.trim() || null,
          quantity: Number(quantity) || 1,
          unit: unit.trim(),
          source,
          value: valueText ? Number(valueText.replace(/[^0-9]/g, '')) : null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah aset');
      toast.success(`Aset ${data.asset.code} ditambahkan`);
      setName(''); setCategory(''); setLocation(''); setQuantity('1'); setUnit('unit'); setValueText(''); setNotes('');
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah aset');
    } finally {
      setSubmitting(false);
    }
  }

  async function changeCondition(id: string, condition: AssetItem['condition']) {
    const res = await fetch(`/api/manajemen/assets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ condition }),
    });
    if (!res.ok) return toast.error('Gagal mengubah kondisi aset');
    load();
  }

  async function archiveAsset(id: string) {
    const res = await fetch(`/api/manajemen/assets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isArchived: true }),
    });
    if (!res.ok) return toast.error('Gagal mengarsipkan aset');
    toast.success('Aset diarsipkan');
    load();
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;

  const needsServiceCount = assets.filter((a) => a.condition === 'needs_service').length;
  const brokenCount = assets.filter((a) => a.condition === 'broken').length;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Aset &amp; Inventaris</h1>
          <p style={{ color: '#5B635C' }}>Barang inventaris dan aset wakaf masjid.</p>
        </div>
        {canManageAssets && (
          <Button style={{ background: '#14532D' }} onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Tutup' : '+ Tambah aset'}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Jumlah barang</p>
            <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{assets.length}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Perlu servis</p>
            <p className="text-lg font-semibold" style={{ color: '#7A4B00' }}>{needsServiceCount}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Rusak</p>
            <p className="text-lg font-semibold" style={{ color: '#9B2C1F' }}>{brokenCount}</p>
          </CardContent>
        </Card>
      </div>

      {canOpenWaqf && (
        <Card style={{ borderColor: '#14532D', borderRadius: 16, background: '#DCEFE3' }}>
          <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4">
            <div>
              <p className="font-medium" style={{ color: '#14532D' }}>Aset wakaf</p>
              <p className="text-xs" style={{ color: '#14532D' }}>Dokumen hanya bisa dibuka Ketua &amp; Sekretaris.</p>
            </div>
            <Button
              variant="outline"
              style={{ borderColor: '#14532D', color: '#14532D' }}
              onClick={() => { setShowWaqf((v) => !v); if (!showWaqf) loadWaqf(); }}
            >
              Lihat dokumen
            </Button>
          </CardContent>
        </Card>
      )}

      {canOpenWaqf && showWaqf && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardHeader><CardTitle className="text-base">Dokumen aset wakaf</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {waqfDocs.length === 0 && <p style={{ color: '#5B635C' }}>Belum ada dokumen.</p>}
            {waqfDocs.map((d) => (
              <a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="block rounded-md border p-3 text-sm underline" style={{ borderColor: '#E4E2D9', color: '#14532D' }}>
                {d.title}{d.description ? ` — ${d.description}` : ''}
              </a>
            ))}
          </CardContent>
        </Card>
      )}

      {showForm && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardHeader><CardTitle className="text-base">Aset baru</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nama barang</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Karpet masjid" />
              </div>
              <div className="space-y-2">
                <Label>Kategori</Label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Perlengkapan" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Lokasi (opsional)</Label>
                <Input value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Jumlah</Label>
                <Input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^0-9]/g, ''))} />
              </div>
              <div className="space-y-2">
                <Label>Satuan</Label>
                <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="unit / roll" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Sumber</Label>
                <Select value={source} onValueChange={(v) => setSource(v as AssetItem['source'])}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="purchase">Beli</SelectItem>
                    <SelectItem value="waqf">Wakaf</SelectItem>
                    <SelectItem value="grant">Hibah</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Nilai (Rp, opsional)</Label>
                <Input inputMode="numeric" value={valueText} onChange={(e) => setValueText(e.target.value.replace(/[^0-9]/g, ''))} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Catatan (opsional)</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </div>
            <Button className="w-full" style={{ background: '#14532D' }} disabled={submitting} onClick={addAsset}>
              {submitting ? 'Menyimpan...' : 'Simpan aset'}
            </Button>
          </CardContent>
        </Card>
      )}

      <Input placeholder="Cari kode, nama, atau kategori..." value={q} onChange={(e) => setQ(e.target.value)} />

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kode</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Lokasi</TableHead>
                <TableHead>Jumlah</TableHead>
                <TableHead>Sumber</TableHead>
                <TableHead>Kondisi</TableHead>
                <TableHead>Nilai</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assets.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-xs">{a.code}</TableCell>
                  <TableCell>{a.name}</TableCell>
                  <TableCell>{a.category}</TableCell>
                  <TableCell>{a.location ?? '-'}</TableCell>
                  <TableCell>{a.quantity} {a.unit}</TableCell>
                  <TableCell>{SOURCE_LABEL[a.source]}</TableCell>
                  <TableCell>
                    {canManageAssets ? (
                      <Select value={a.condition} onValueChange={(v) => changeCondition(a.id, v as AssetItem['condition'])}>
                        <SelectTrigger className="h-7 w-32 text-xs">
                          <Badge style={CONDITION_BADGE[a.condition]}>{CONDITION_LABEL[a.condition]}</Badge>
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(CONDITION_LABEL).map(([value, label]) => (
                            <SelectItem key={value} value={value}>{label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge style={CONDITION_BADGE[a.condition]}>{CONDITION_LABEL[a.condition]}</Badge>
                    )}
                  </TableCell>
                  <TableCell>{a.value ? formatRupiah(a.value) : '-'}</TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap">
                    <Button variant="outline" size="sm" onClick={() => printQrLabel(a.code)}>Cetak QR</Button>
                    {canManageAssets && !a.isArchived && (
                      <Button variant="outline" size="sm" onClick={() => archiveAsset(a.id)}>Arsipkan</Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {assets.length === 0 && (
                <TableRow><TableCell colSpan={9} className="text-center" style={{ color: '#5B635C' }}>Belum ada aset.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
