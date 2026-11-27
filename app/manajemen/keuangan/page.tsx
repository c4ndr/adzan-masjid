'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface Fund {
  id: string;
  name: string;
  type: 'operational' | 'restricted';
  isActive: boolean;
  balance: string;
}

interface TxRow {
  id: string;
  direction: 'in' | 'out';
  amount: string;
  trxDate: string;
  description: string;
  status: 'pending' | 'approved' | 'rejected';
  isCorrected: boolean;
  correctionOfId: string | null;
  fund: { id: string; name: string };
  category: { id: string; name: string };
  attachmentCount: number;
}

interface Summary {
  openingBalance: string;
  income: string;
  expense: string;
  closingBalance: string;
}

const STATUS_LABEL: Record<TxRow['status'], string> = {
  pending: 'Menunggu',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function KeuanganPage() {
  const { mosqueId, can } = useActiveMembership();
  const router = useRouter();

  const [funds, setFunds] = useState<Fund[]>([]);
  const [fundId, setFundId] = useState<string>('all');
  const [month, setMonth] = useState(currentMonth());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [rows, setRows] = useState<TxRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/funds?mosqueId=${mosqueId}`)
      .then((res) => res.json())
      .then((data) => setFunds(data.funds ?? []))
      .catch(() => toast.error('Gagal memuat pos dana'));
  }, [mosqueId]);

  useEffect(() => {
    if (!mosqueId) return;
    const id = setTimeout(() => {
      setLoading(true);
      const fundQuery = fundId !== 'all' ? `&fundId=${fundId}` : '';
      Promise.all([
        fetch(`/api/manajemen/transactions/summary?mosqueId=${mosqueId}&month=${month}${fundQuery}`).then((r) => r.json()),
        fetch(`/api/manajemen/transactions?mosqueId=${mosqueId}&month=${month}${fundQuery}`).then((r) => r.json()),
      ])
        .then(([summaryData, txData]) => {
          setSummary(summaryData);
          setRows(txData.transactions ?? []);
        })
        .catch(() => toast.error('Gagal memuat data keuangan'))
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(id);
  }, [mosqueId, fundId, month]);

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Keuangan &amp; Pos Dana</h1>
          <p style={{ color: '#5B635C' }}>Buku kas, saldo per pos dana, dan transfer antar pos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('manageFundsCategories') && (
            <Link href="/manajemen/keuangan/pos-dana">
              <Button variant="outline">Kelola Pos Dana &amp; Kategori</Button>
            </Link>
          )}
          {can('transferBetweenFunds') && (
            <Link href="/manajemen/keuangan/transfer">
              <Button variant="outline">Transfer antar pos</Button>
            </Link>
          )}
          {(can('recordIncome') || can('recordExpense')) && (
            <Link href="/manajemen/keuangan/catat">
              <Button style={{ background: '#14532D' }}>+ Catat transaksi</Button>
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setFundId('all')}
            className="rounded-full px-3 py-1 text-sm"
            style={fundId === 'all' ? { background: '#14532D', color: '#fff' } : { background: '#fff', border: '1px solid #E4E2D9' }}
          >
            Semua
          </button>
          {funds.map((f) => (
            <button
              key={f.id}
              onClick={() => setFundId(f.id)}
              className="rounded-full px-3 py-1 text-sm"
              style={fundId === f.id ? { background: '#14532D', color: '#fff' } : { background: '#fff', border: '1px solid #E4E2D9' }}
            >
              {f.name}
            </button>
          ))}
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-md border px-3 py-1 text-sm"
          style={{ borderColor: '#E4E2D9' }}
        />
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Saldo awal bulan', summary.openingBalance],
            ['Pemasukan', summary.income],
            ['Pengeluaran', summary.expense],
            ['Saldo akhir', summary.closingBalance],
          ].map(([label, value]) => (
            <Card key={label} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="py-4">
                <p className="text-xs" style={{ color: '#5B635C' }}>{label}</p>
                <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{formatRupiah(value)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: '#E4E2D9', color: '#5B635C' }}>
                <th className="p-3">Tanggal</th>
                <th className="p-3">Keterangan</th>
                <th className="p-3">Pos dana</th>
                <th className="p-3">Kategori</th>
                <th className="p-3 text-right">Masuk</th>
                <th className="p-3 text-right">Keluar</th>
                <th className="p-3">Bukti</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={8} className="p-4 text-center" style={{ color: '#5B635C' }}>Memuat...</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={8} className="p-4 text-center" style={{ color: '#5B635C' }}>Belum ada transaksi bulan ini.</td></tr>
              )}
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="cursor-pointer border-b hover:bg-black/[0.02]"
                  style={{ borderColor: '#E4E2D9' }}
                  onClick={() => router.push(`/manajemen/keuangan/${r.id}`)}
                >
                  <td className="p-3">{new Date(r.trxDate).toLocaleDateString('id-ID')}</td>
                  <td className="p-3">
                    {r.description}
                    {r.isCorrected && <Badge className="ml-2" variant="outline">Dikoreksi</Badge>}
                    {r.correctionOfId && <Badge className="ml-2" variant="outline">Koreksi</Badge>}
                  </td>
                  <td className="p-3">{r.fund.name}</td>
                  <td className="p-3">{r.category.name}</td>
                  <td className="p-3 text-right" style={{ color: '#14532D' }}>
                    {r.direction === 'in' ? formatRupiah(r.amount) : ''}
                  </td>
                  <td className="p-3 text-right" style={{ color: '#9B2C1F' }}>
                    {r.direction === 'out' ? formatRupiah(r.amount) : ''}
                  </td>
                  <td className="p-3">{r.attachmentCount > 0 ? `${r.attachmentCount} file` : '-'}</td>
                  <td className="p-3">{STATUS_LABEL[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <p className="text-xs" style={{ color: '#5B635C' }}>
        Transaksi tidak bisa dihapus, hanya dikoreksi. Setiap perubahan tercatat di riwayat audit.
      </p>
    </div>
  );
}
