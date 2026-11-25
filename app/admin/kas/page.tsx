'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, addDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { KasEntry, KasEntryType } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export default function KasPage() {
  const { user } = useManajemenAuth();
  const [entries, setEntries] = useState<KasEntry[]>([]);
  const [type, setType] = useState<KasEntryType>('in');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'kas'), orderBy('date', 'desc'));
    return onSnapshot(q, (snap) => {
      setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KasEntry));
    });
  }, []);

  const saldo = useMemo(
    () => entries.reduce((sum, e) => sum + (e.type === 'in' ? e.amount : -e.amount), 0),
    [entries]
  );

  async function handleAdd() {
    const amountNum = parseInt(amount, 10);
    if (!amountNum || !description.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'kas'), {
        type,
        amount: amountNum,
        description: description.trim(),
        date: new Date(date).getTime(),
        createdBy: user.id.toString(),
        createdAt: Date.now(),
      });
      setAmount('');
      setDescription('');
      toast.success('Transaksi kas ditambahkan');
    } catch {
      toast.error('Gagal menambahkan transaksi');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'kas', id));
      toast.success('Transaksi dihapus');
    } catch {
      toast.error('Gagal menghapus transaksi');
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Kas Masjid</h1>
        <p className="text-muted-foreground">Saldo &amp; transaksi ini tampil juga di TV masjid.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Saldo saat ini</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">{IDR.format(saldo)}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah transaksi</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Jenis</Label>
              <Select value={type} onValueChange={(v) => setType(v as KasEntryType)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="in">Masuk</SelectItem>
                  <SelectItem value="out">Keluar</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tanggal</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Jumlah (Rp)</Label>
            <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Keterangan</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <Button onClick={handleAdd} disabled={submitting || !amount || !description.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Riwayat transaksi</CardTitle>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada transaksi.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Keterangan</TableHead>
                  <TableHead>Jumlah</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{new Date(e.date).toLocaleDateString('id-ID')}</TableCell>
                    <TableCell>
                      <Badge variant={e.type === 'in' ? 'default' : 'destructive'}>
                        {e.type === 'in' ? 'Masuk' : 'Keluar'}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-normal">{e.description}</TableCell>
                    <TableCell>{IDR.format(e.amount)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(e.id)}>
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
