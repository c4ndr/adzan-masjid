'use client';

import { useEffect, useState } from 'react';
import { collection, addDoc, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import type { PetugasJumat } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export default function PetugasJumatPage() {
  const { user } = useManajemenAuth();
  const [items, setItems] = useState<PetugasJumat[]>([]);
  const [date, setDate] = useState(todayISO());
  const [khotib, setKhotib] = useState('');
  const [muroqi, setMuroqi] = useState('');
  const [muadzin, setMuadzin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'petugasJumat'), orderBy('date', 'desc'));
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PetugasJumat));
    });
  }, []);

  async function handleAdd() {
    if (!khotib.trim() || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'petugasJumat'), {
        date: new Date(date).getTime(),
        khotib: khotib.trim(),
        muroqi: muroqi.trim(),
        muadzin: muadzin.trim(),
        createdBy: user.id.toString(),
        createdAt: Date.now(),
      });
      setKhotib('');
      setMuroqi('');
      setMuadzin('');
      toast.success('Petugas Jumat ditambahkan');
    } catch {
      toast.error('Gagal menambahkan petugas Jumat');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'petugasJumat', id));
      toast.success('Dihapus');
    } catch {
      toast.error('Gagal menghapus');
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Petugas Jumat</h1>
        <p className="text-muted-foreground">
          Tampil otomatis di TV masjid pada hari Jumat yang tanggalnya cocok.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah petugas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Tanggal Jumat</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Khotib</Label>
            <Input value={khotib} onChange={(e) => setKhotib(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Muroqi</Label>
            <Input value={muroqi} onChange={(e) => setMuroqi(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Muadzin</Label>
            <Input value={muadzin} onChange={(e) => setMuadzin(e.target.value)} />
          </div>
          <Button onClick={handleAdd} disabled={submitting || !khotib.trim()}>
            Tambah
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Jadwal petugas</CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada data.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Khotib</TableHead>
                  <TableHead>Muroqi</TableHead>
                  <TableHead>Muadzin</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      {new Date(item.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </TableCell>
                    <TableCell className="whitespace-normal">{item.khotib}</TableCell>
                    <TableCell className="whitespace-normal">{item.muroqi}</TableCell>
                    <TableCell className="whitespace-normal">{item.muadzin}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}>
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
