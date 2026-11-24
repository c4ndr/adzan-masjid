'use client';

import { useEffect, useState } from 'react';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

type ReportType = 'friday' | 'monthly' | 'yearly';
interface Fund { id: string; name: string }
interface ReportRow { fundId: string; fundName: string; openingBalance: string; income: string; expense: string; closingBalance: string }
interface ReportTx { id: string; direction: 'in' | 'out'; amount: string; trxDate: string; description: string; fundName: string; categoryName: string }
interface ReportPreview { label: string; periodStart: string; periodEnd: string; funds: ReportRow[]; transactions: ReportTx[] }

function todayStr() { return new Date().toISOString().slice(0, 10); }
function thisMonthStr() { return new Date().toISOString().slice(0, 7); }

export default function LaporanPage() {
  const { memberships } = useManajemenAuth();
  const mosqueId = (memberships.find((m) => m.role === 'chair') ?? memberships[0])?.mosqueId;

  const [funds, setFunds] = useState<Fund[]>([]);
  const [type, setType] = useState<ReportType>('friday');
  const [date, setDate] = useState(todayStr());
  const [fundId, setFundId] = useState<string>('all');
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [shareResult, setShareResult] = useState<{ url: string; whatsappText: string } | null>(null);

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/funds?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setFunds(d.funds ?? []));
  }, [mosqueId]);

  function changeType(nextType: ReportType) {
    setType(nextType);
    if (nextType === 'monthly') setDate(thisMonthStr());
    else if (nextType === 'yearly') setDate(String(new Date().getFullYear()));
    else setDate(todayStr());
  }

  function loadPreview() {
    if (!mosqueId) return;
    setLoading(true);
    const fundQuery = fundId !== 'all' ? `&fundId=${fundId}` : '';
    fetch(`/api/manajemen/reports?mosqueId=${mosqueId}&type=${type}&date=${date}${fundQuery}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setPreview(d);
      })
      .catch((err) => toast.error(err.message || 'Gagal memuat laporan'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const t = setTimeout(loadPreview, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mosqueId, type, date, fundId]);

  async function handleShare() {
    if (!mosqueId) return;
    try {
      const res = await fetch('/api/manajemen/reports/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mosqueId, type, date, fundId: fundId !== 'all' ? fundId : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setShareResult(data);
      toast.success('Tautan dibuat — berlaku 30 hari');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat tautan');
    }
  }

  const downloadUrl = mosqueId
    ? `/api/manajemen/reports/pdf?mosqueId=${mosqueId}&type=${type}&date=${date}${fundId !== 'all' ? `&fundId=${fundId}` : ''}`
    : '#';

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Laporan</h1>
        <p style={{ color: '#5B635C' }}>Pratinjau, unduh PDF, atau bagikan laporan keuangan ke jamaah.</p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="space-y-3 pt-6">
          <div className="flex flex-wrap gap-2">
            <Select value={type} onValueChange={(v) => changeType((v ?? 'friday') as ReportType)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="friday">Jumat</SelectItem>
                <SelectItem value="monthly">Bulanan</SelectItem>
                <SelectItem value="yearly">Tahunan</SelectItem>
              </SelectContent>
            </Select>

            {type === 'friday' && <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border px-3 py-1 text-sm" style={{ borderColor: '#E4E2D9' }} />}
            {type === 'monthly' && <input type="month" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border px-3 py-1 text-sm" style={{ borderColor: '#E4E2D9' }} />}
            {type === 'yearly' && (
              <input type="number" value={date} onChange={(e) => setDate(e.target.value)} className="w-24 rounded-md border px-3 py-1 text-sm" style={{ borderColor: '#E4E2D9' }} />
            )}

            <Select value={fundId} onValueChange={(v) => setFundId(v ?? 'all')}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua pos dana</SelectItem>
                {funds.map((f) => (
                  <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap gap-2">
            <a href={downloadUrl} target="_blank" rel="noreferrer"><Button variant="outline">Unduh PDF</Button></a>
            <Button onClick={handleShare} style={{ background: '#14532D' }}>Bagikan ke WhatsApp</Button>
          </div>

          {shareResult && (
            <div className="space-y-1 rounded-md border p-3 text-sm" style={{ borderColor: '#E4E2D9' }}>
              <p style={{ color: '#5B635C' }}>Tautan (berlaku 30 hari):</p>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareResult.whatsappText)}`}
                target="_blank"
                rel="noreferrer"
                className="underline"
                style={{ color: '#14532D' }}
              >
                Buka WhatsApp dengan teks siap kirim
              </a>
              <p className="break-all text-xs" style={{ color: '#5B635C' }}>{shareResult.url}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {loading && <p style={{ color: '#5B635C' }}>Memuat pratinjau...</p>}

      {preview && !loading && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="space-y-4 pt-6">
            <p className="font-medium" style={{ color: '#1A1D1A' }}>{preview.label}</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left" style={{ color: '#5B635C' }}>
                  <th className="pb-2">Pos Dana</th>
                  <th className="pb-2 text-right">Saldo Awal</th>
                  <th className="pb-2 text-right">Masuk</th>
                  <th className="pb-2 text-right">Keluar</th>
                  <th className="pb-2 text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody>
                {preview.funds.map((f) => (
                  <tr key={f.fundId} className="border-t" style={{ borderColor: '#E4E2D9' }}>
                    <td className="py-2">{f.fundName}</td>
                    <td className="py-2 text-right">{formatRupiah(f.openingBalance)}</td>
                    <td className="py-2 text-right" style={{ color: '#14532D' }}>{formatRupiah(f.income)}</td>
                    <td className="py-2 text-right" style={{ color: '#9B2C1F' }}>{formatRupiah(f.expense)}</td>
                    <td className="py-2 text-right font-medium">{formatRupiah(f.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="font-medium" style={{ color: '#1A1D1A' }}>Rincian Transaksi ({preview.transactions.length})</p>
            <div className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {preview.transactions.map((t) => (
                <div key={t.id} className="flex justify-between border-b py-1" style={{ borderColor: '#E4E2D9' }}>
                  <span>{new Date(t.trxDate).toLocaleDateString('id-ID')} — {t.description}</span>
                  <span style={{ color: t.direction === 'in' ? '#14532D' : '#9B2C1F' }}>
                    {t.direction === 'in' ? '+' : '-'} {formatRupiah(t.amount)}
                  </span>
                </div>
              ))}
              {preview.transactions.length === 0 && <p style={{ color: '#5B635C' }}>Tidak ada transaksi pada periode ini.</p>}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
