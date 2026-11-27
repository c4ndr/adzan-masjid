'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useManajemenAuth, useActiveMembership } from '@/lib/manajemen/auth-context';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { formatHijriDate, fetchHijriDate, type HijriDate } from '@/lib/prayer-times';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CashflowChart } from '@/components/manajemen/cashflow-chart';
import { toast } from 'sonner';

interface FundRow { id: string; name: string; type: 'operational' | 'restricted'; balance: string }
interface PendingRow { id: string; description: string; amount: string; direction: 'in' | 'out'; fundName: string; categoryName: string }
interface RecentRow { id: string; direction: 'in' | 'out'; amount: string; trxDate: string; description: string; status: string; fundName: string }
interface DashboardData {
  totalBalance: string;
  funds: FundRow[];
  incomeThisMonth: { amount: string; count: number };
  expenseThisMonth: { amount: string; count: number };
  lastFridayInfaq: { date: string; amount: string } | null;
  pendingApprovals: PendingRow[];
  recentTransactions: RecentRow[];
  cashflow6Months: { month: string; income: string; expense: string }[];
}

export default function DashboardPage() {
  const { user } = useManajemenAuth();
  const { mosqueId, role, can } = useActiveMembership();

  const [data, setData] = useState<DashboardData | null>(null);
  const [hijri, setHijri] = useState<HijriDate | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!mosqueId) return;
    const id = setTimeout(() => {
      setLoading(true);
      fetch(`/api/manajemen/dashboard?mosqueId=${mosqueId}`)
        .then((r) => r.json())
        .then((d) => {
          if (d.error) throw new Error(d.error);
          setData(d);
        })
        .catch((err) => toast.error(err.message || 'Gagal memuat dashboard'))
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(id);
  }, [mosqueId]);

  useEffect(() => {
    fetchHijriDate().then(setHijri).catch(() => {});
  }, []);

  const totalFundAmount = data ? data.funds.reduce((s, f) => s + Number(f.balance), 0) : 0;

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (loading || !data) return <p style={{ color: '#5B635C' }}>Memuat...</p>;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>
            Assalamu&apos;alaikum, {user?.name}
          </h1>
          <p style={{ color: '#5B635C' }}>
            {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            {hijri && ` · ${formatHijriDate(hijri)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/manajemen/reports/pdf?mosqueId=${mosqueId}&type=monthly&date=${new Date().toISOString().slice(0, 7)}`} target="_blank" rel="noreferrer">
            <Button variant="outline">Unduh Laporan PDF</Button>
          </a>
          {can('recordExpense') && (
            <Link href="/manajemen/keuangan/catat"><Button variant="outline">+ Pengeluaran</Button></Link>
          )}
          {can('recordIncome') && (
            <Link href="/manajemen/keuangan/catat"><Button style={{ background: '#14532D' }}>+ Pemasukan</Button></Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card style={{ background: '#14532D', borderRadius: 16, border: 'none' }}>
          <CardContent className="py-4">
            <p className="text-xs text-white/70">Total saldo semua dana</p>
            <p className="text-lg font-semibold text-white">{formatRupiah(data.totalBalance)}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Pemasukan bulan ini</p>
            <p className="text-lg font-semibold" style={{ color: '#14532D' }}>{data.incomeThisMonth.count} transaksi</p>
            <p className="text-xs" style={{ color: '#5B635C' }}>{formatRupiah(data.incomeThisMonth.amount)}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Pengeluaran bulan ini</p>
            <p className="text-lg font-semibold" style={{ color: '#9B2C1F' }}>{data.expenseThisMonth.count} transaksi</p>
            <p className="text-xs" style={{ color: '#5B635C' }}>{formatRupiah(data.expenseThisMonth.amount)}</p>
          </CardContent>
        </Card>
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="py-4">
            <p className="text-xs" style={{ color: '#5B635C' }}>Infaq Jumat terakhir</p>
            {data.lastFridayInfaq ? (
              <>
                <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{formatRupiah(data.lastFridayInfaq.amount)}</p>
                <p className="text-xs" style={{ color: '#5B635C' }}>{new Date(data.lastFridayInfaq.date).toLocaleDateString('id-ID')}</p>
              </>
            ) : (
              <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {data.funds.map((f) => {
          const pct = totalFundAmount > 0 ? (Number(f.balance) / totalFundAmount) * 100 : 0;
          return (
            <Card key={f.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="space-y-2 py-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium" style={{ color: '#1A1D1A' }}>{f.name}</p>
                  <Badge
                    style={
                      f.type === 'operational'
                        ? { background: '#DCEFE3', color: '#14532D' }
                        : { background: '#FBF0DC', color: '#7A4B00' }
                    }
                  >
                    {f.type === 'operational' ? 'Operasional' : 'Terikat'}
                  </Badge>
                </div>
                <p className="text-lg font-semibold" style={{ color: '#1A1D1A' }}>{formatRupiah(f.balance)}</p>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: '#E4E2D9' }}>
                  <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: '#14532D' }} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="py-4">
          <p className="mb-2 font-medium" style={{ color: '#1A1D1A' }}>Arus Kas 6 Bulan</p>
          <CashflowChart data={data.cashflow6Months} />
        </CardContent>
      </Card>

      {data.pendingApprovals.length > 0 && (
        <Card style={{ borderColor: '#B7832B', borderRadius: 16, background: '#FBF0DC' }}>
          <CardContent className="space-y-2 py-4">
            <p className="font-medium" style={{ color: '#7A4B00' }}>
              {role === 'chair' ? 'Menunggu persetujuan Ketua' : 'Pengajuan Anda yang menunggu persetujuan'}
            </p>
            {data.pendingApprovals.map((p) => (
              <Link key={p.id} href={`/manajemen/keuangan/${p.id}`} className="block text-sm underline" style={{ color: '#7A4B00' }}>
                {p.description} — {p.fundName} / {p.categoryName} — {formatRupiah(p.amount)}
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="overflow-x-auto p-0">
          <p className="p-4 pb-0 font-medium" style={{ color: '#1A1D1A' }}>5 Transaksi Terbaru</p>
          <table className="w-full text-sm">
            <tbody>
              {data.recentTransactions.map((t) => (
                <tr key={t.id} className="border-t" style={{ borderColor: '#E4E2D9' }}>
                  <td className="p-3">{new Date(t.trxDate).toLocaleDateString('id-ID')}</td>
                  <td className="p-3">{t.description}</td>
                  <td className="p-3">{t.fundName}</td>
                  <td className="p-3 text-right" style={{ color: t.direction === 'in' ? '#14532D' : '#9B2C1F' }}>
                    {t.direction === 'in' ? '+' : '-'} {formatRupiah(t.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
