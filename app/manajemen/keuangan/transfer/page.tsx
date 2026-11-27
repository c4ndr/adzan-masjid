'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

interface Fund { id: string; name: string; type: 'operational' | 'restricted'; isActive: boolean }

export default function TransferPage() {
  const { mosqueId, can } = useActiveMembership();
  const router = useRouter();

  const [funds, setFunds] = useState<Fund[]>([]);
  const [fromFundId, setFromFundId] = useState('');
  const [toFundId, setToFundId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [trxDate, setTrxDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/funds?mosqueId=${mosqueId}`).then((r) => r.json()).then((d) => setFunds(d.funds ?? []));
  }, [mosqueId]);

  const fromFund = funds.find((f) => f.id === fromFundId);
  const toFund = funds.find((f) => f.id === toFundId);
  const needsReason = fromFund?.type === 'restricted' && toFund?.type === 'operational';
  const amount = parseInt(amountText.replace(/[^0-9]/g, ''), 10) || 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mosqueId || !fromFundId || !toFundId || !amount || !description.trim()) {
      toast.error('Lengkapi data transfer');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mosqueId,
          fromFundId,
          toFundId,
          amount,
          trxDate,
          description: description.trim(),
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat transfer');
      toast.success(data.transaction.status === 'pending' ? 'Transfer dikirim, menunggu persetujuan Ketua' : 'Transfer berhasil');
      router.push('/manajemen/keuangan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat transfer');
    } finally {
      setSubmitting(false);
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('transferBetweenFunds')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses transfer antar pos dana.</p>;
  }

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Transfer antar Pos Dana</h1>
        <p style={{ color: '#5B635C' }}>Pindahkan dana antar pos — tercatat sebagai dua transaksi berpasangan.</p>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Dari pos dana</Label>
              <Select value={fromFundId} onValueChange={(v) => setFromFundId(v ?? "")}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Pilih pos asal" /></SelectTrigger>
                <SelectContent>
                  {funds.filter((f) => f.isActive).map((f) => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Ke pos dana</Label>
              <Select value={toFundId} onValueChange={(v) => setToFundId(v ?? "")}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Pilih pos tujuan" /></SelectTrigger>
                <SelectContent>
                  {funds.filter((f) => f.isActive && f.id !== fromFundId).map((f) => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {needsReason && (
              <p className="rounded-md p-2 text-xs" style={{ background: '#FBF0DC', color: '#7A4B00' }}>
                Transfer dari dana terikat ke dana operasional wajib diisi alasan dan akan menunggu
                persetujuan Ketua.
              </p>
            )}

            <div className="space-y-2">
              <Label>Nominal (Rp)</Label>
              <Input inputMode="numeric" value={amountText} onChange={(e) => setAmountText(e.target.value.replace(/[^0-9]/g, ''))} />
            </div>

            <div className="space-y-2">
              <Label>Tanggal</Label>
              <Input type="date" value={trxDate} onChange={(e) => setTrxDate(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label>Keterangan</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            </div>

            {needsReason && (
              <div className="space-y-2">
                <Label>Alasan transfer (wajib)</Label>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
              </div>
            )}

            <Button type="submit" className="w-full" style={{ background: '#14532D' }} disabled={submitting}>
              {submitting ? 'Memproses...' : 'Transfer'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
