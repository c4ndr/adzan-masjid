'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { DisplaySettings } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

const EMPTY: DisplaySettings = {
  backgroundType: 'color',
  backgroundColor: '#0f172a',
  backgroundImageUrl: '',
  clockStyle: 'digital',
  accentColor: '#22c55e',
};

export default function TampilanPage() {
  const [form, setForm] = useState<DisplaySettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'display')).then((snap) => {
      if (snap.exists()) setForm(snap.data() as DisplaySettings);
      setLoading(false);
    });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'display'), form);
      toast.success('Tampilan disimpan');
    } catch {
      toast.error('Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-muted-foreground">Memuat...</p>;

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tampilan</h1>
        <p className="text-muted-foreground">Atur background dan gaya jam di TV.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Background</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Jenis Background</Label>
            <Select
              value={form.backgroundType}
              onValueChange={(v) => setForm({ ...form, backgroundType: v as 'color' | 'image' })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="color">Warna polos</SelectItem>
                <SelectItem value="image">Gambar</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {form.backgroundType === 'color' ? (
            <div className="space-y-2">
              <Label>Warna Background</Label>
              <Input
                type="color"
                value={form.backgroundColor}
                onChange={(e) => setForm({ ...form, backgroundColor: e.target.value })}
                className="h-10 w-20 p-1"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <Label>URL Gambar Background</Label>
              <p className="text-xs text-muted-foreground">
                Upload foto dulu di{' '}
                <a href="https://upload.zasaqu.uk" target="_blank" className="underline">
                  upload.zasaqu.uk
                </a>
                , lalu tempel link hasil upload-nya di sini.
              </p>
              {form.backgroundImageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.backgroundImageUrl} alt="Preview" className="h-32 w-full rounded-md object-cover" />
              )}
              <Input
                type="url"
                placeholder="https://upload.zasaqu.uk/..."
                value={form.backgroundImageUrl}
                onChange={(e) => setForm({ ...form, backgroundImageUrl: e.target.value })}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>Gaya Jam</Label>
            <Select
              value={form.clockStyle}
              onValueChange={(v) => setForm({ ...form, clockStyle: v as 'digital' | 'analog' })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="digital">Digital</SelectItem>
                <SelectItem value="analog">Analog</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Warna Aksen</Label>
            <Input
              type="color"
              value={form.accentColor}
              onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
              className="h-10 w-20 p-1"
            />
          </div>

          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
