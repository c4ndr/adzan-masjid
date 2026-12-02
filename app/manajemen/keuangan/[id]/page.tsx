'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { formatRupiah } from '@/lib/manajemen/format-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface Attachment { id: string; mimeType: string; sizeBytes: number; url: string }
interface AuditEntry { id: string; action: string; byName: string; createdAt: string }
interface Detail {
  id: string;
  direction: 'in' | 'out';
  amount: string;
  trxDate: string;
  description: string;
  donorName: string | null;
  donorNamePublic: boolean;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string | null;
  isCorrected: boolean;
  correctionOfId: string | null;
  correctionChildId: string | null;
  correctionReason: string | null;
  fund: { id: string; name: string };
  category: { id: string; name: string };
  createdByName: string;
  approvedByName: string | null;
  canCorrect: boolean;
  attachments: Attachment[];
}

const ACTION_LABEL: Record<string, string> = {
  'transaction.created': 'Transaksi dicatat',
  'transaction.approved': 'Disetujui',
  'transaction.rejected': 'Ditolak',
  'transaction.edited': 'Keterangan/kategori diubah',
  'transaction.corrected': 'Dikoreksi',
  'transaction.attachment_added': 'Bukti ditambahkan',
  'transaction.transfer_created': 'Transfer dibuat',
};

export default function TransaksiDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useActiveMembership();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectReason, setRejectReason] = useState('');
  const [correctReason, setCorrectReason] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    setLoading(true);
    fetch(`/api/manajemen/transactions/${id}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setDetail(data.transaction);
        setAuditLogs(data.auditLogs ?? []);
      })
      .catch((err) => toast.error(err.message || 'Gagal memuat transaksi'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [id]);

  async function approve() {
    setBusy(true);
    try {
      const res = await fetch(`/api/manajemen/transactions/${id}/approve`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success('Transaksi disetujui');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyetujui');
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!rejectReason.trim()) return toast.error('Alasan penolakan wajib diisi');
    setBusy(true);
    try {
      const res = await fetch(`/api/manajemen/transactions/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success('Transaksi ditolak');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menolak');
    } finally {
      setBusy(false);
    }
  }

  async function correct() {
    if (correctReason.trim().length < 10) return toast.error('Alasan koreksi minimal 10 karakter');
    setBusy(true);
    try {
      const res = await fetch(`/api/manajemen/transactions/${id}/correct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: correctReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success('Koreksi dibuat');
      router.push(`/manajemen/keuangan/${data.transaction.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat koreksi');
    } finally {
      setBusy(false);
    }
  }

  // Harus sama persis dengan HARD_DELETE_CONFIRM_PHRASE di lib/manajemen/finance.ts —
  // server yang memutuskan (ini cuma supaya tombol tidak aktif sebelum diketik benar).
  const DELETE_CONFIRM_PHRASE = 'HAPUS PERMANEN';

  async function hardDelete() {
    if (deleteConfirm.trim().toUpperCase() !== DELETE_CONFIRM_PHRASE) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/manajemen/transactions/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: deleteConfirm.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success('Transaksi dihapus permanen');
      router.push('/manajemen/keuangan');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus');
    } finally {
      setBusy(false);
    }
  }

  if (loading || !detail) return <p style={{ color: '#5B635C' }}>Memuat...</p>;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" onClick={() => router.push('/manajemen/keuangan')}>← Kembali ke buku kas</Button>
      </div>

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="space-y-3 pt-6">
          <div className="flex items-center justify-between">
            <p className="text-2xl font-semibold" style={{ color: detail.direction === 'in' ? '#14532D' : '#9B2C1F' }}>
              {detail.direction === 'in' ? '+' : '-'} {formatRupiah(detail.amount)}
            </p>
            <Badge variant="outline">{detail.status === 'pending' ? 'Menunggu' : detail.status === 'approved' ? 'Disetujui' : 'Ditolak'}</Badge>
          </div>
          <p style={{ color: '#1A1D1A' }}>{detail.description}</p>
          <div className="grid grid-cols-2 gap-2 text-sm" style={{ color: '#5B635C' }}>
            <p>Tanggal: {new Date(detail.trxDate).toLocaleDateString('id-ID')}</p>
            <p>Pos dana: {detail.fund.name}</p>
            <p>Kategori: {detail.category.name}</p>
            <p>Dicatat oleh: {detail.createdByName}</p>
            {detail.approvedByName && <p>Diproses oleh: {detail.approvedByName}</p>}
            {detail.donorName && <p>Donatur: {detail.donorName} {detail.donorNamePublic ? '(publik)' : '(privat)'}</p>}
          </div>

          {detail.rejectionReason && (
            <p className="rounded-md p-2 text-sm" style={{ background: '#FBE4E1', color: '#9B2C1F' }}>
              Alasan ditolak: {detail.rejectionReason}
            </p>
          )}
          {detail.isCorrected && detail.correctionChildId && (
            <p className="text-sm">
              <Badge variant="outline">Dikoreksi</Badge>{' '}
              <a className="underline" href={`/manajemen/keuangan/${detail.correctionChildId}`}>Lihat transaksi koreksinya</a>
            </p>
          )}
          {detail.correctionOfId && (
            <p className="text-sm">
              Ini transaksi koreksi dari{' '}
              <a className="underline" href={`/manajemen/keuangan/${detail.correctionOfId}`}>transaksi #{detail.correctionOfId}</a>
              {detail.correctionReason && <> — {detail.correctionReason}</>}
            </p>
          )}

          {detail.attachments.length > 0 && (
            <div className="space-y-1">
              <Label>Bukti</Label>
              {detail.attachments.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="block text-sm underline" style={{ color: '#14532D' }}>
                  Lihat bukti ({a.mimeType}, {(a.sizeBytes / 1024).toFixed(0)} KB)
                </a>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {detail.status === 'pending' && can('approveRejectExpense') && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="space-y-3 pt-6">
            <p className="font-medium" style={{ color: '#1A1D1A' }}>Menunggu persetujuan</p>
            <Button onClick={approve} disabled={busy} style={{ background: '#14532D' }}>Setujui</Button>
            <div className="space-y-2">
              <Label>Alasan penolakan</Label>
              <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={2} />
              <Button onClick={reject} disabled={busy} variant="outline" style={{ color: '#9B2C1F', borderColor: '#9B2C1F' }}>
                Tolak
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      {detail.status === 'pending' && !can('approveRejectExpense') && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="pt-6">
            <p className="text-sm" style={{ color: '#5B635C' }}>Menunggu persetujuan Ketua.</p>
          </CardContent>
        </Card>
      )}

      {detail.canCorrect && (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardContent className="space-y-2 pt-6">
            <Label>Koreksi transaksi (alasan min. 10 karakter)</Label>
            <Textarea value={correctReason} onChange={(e) => setCorrectReason(e.target.value)} rows={2} />
            <Button onClick={correct} disabled={busy} variant="outline">Buat Koreksi</Button>
          </CardContent>
        </Card>
      )}

      {can('hardDeleteTransaction') && (
        <Card style={{ borderColor: '#F3B9B2', borderRadius: 16 }}>
          <CardContent className="space-y-2 pt-6">
            <p className="font-medium" style={{ color: '#9B2C1F' }}>Hapus permanen</p>
            <p className="text-sm" style={{ color: '#5B635C' }}>
              Menghapus baris ini (serta pasangan transfer/koreksinya bila ada) dari database untuk
              selamanya — bukan koreksi, tidak bisa dibatalkan. Salinan datanya tetap tersimpan di
              riwayat audit sebagai satu-satunya jejak yang tersisa. Ketik <strong>{DELETE_CONFIRM_PHRASE}</strong> untuk mengaktifkan tombol.
            </p>
            <Input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder={DELETE_CONFIRM_PHRASE}
            />
            <Button
              onClick={hardDelete}
              disabled={busy || deleteConfirm.trim().toUpperCase() !== DELETE_CONFIRM_PHRASE}
              variant="outline"
              style={{ color: '#9B2C1F', borderColor: '#9B2C1F' }}
            >
              Hapus Permanen
            </Button>
          </CardContent>
        </Card>
      )}

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardContent className="space-y-2 pt-6">
          <Label>Riwayat audit</Label>
          {auditLogs.map((l) => (
            <p key={l.id} className="text-sm" style={{ color: '#5B635C' }}>
              {new Date(l.createdAt).toLocaleString('id-ID')} — {ACTION_LABEL[l.action] ?? l.action} oleh {l.byName}
            </p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
