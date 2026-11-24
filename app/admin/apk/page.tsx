'use client';

import { useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Download, Smartphone } from 'lucide-react';
import { toast } from 'sonner';

interface ApkInfo {
  url: string;
  fileName: string;
  version: string;
  uploadedAt: number;
}

interface FileItem {
  name: string;
  url: string;
  size: number;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function ApkPage() {
  const [info, setInfo] = useState<ApkInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [version, setVersion] = useState('');
  const [existingApks, setExistingApks] = useState<FileItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'apk')).then((snap) => {
      if (snap.exists()) setInfo(snap.data() as ApkInfo);
      setLoading(false);
    });
    // Tab File & tab ini pakai folder upload yang sama — tampilkan file .apk yang sudah ada di sana
    // (misal yang pernah diupload lewat tab File) supaya bisa langsung dijadikan versi aktif tanpa upload ulang.
    fetch('/api/files?type=other')
      .then((res) => res.json())
      .then((data) => setExistingApks((data.files ?? []).filter((f: FileItem) => f.name.toLowerCase().endsWith('.apk'))))
      .catch(() => {});
  }, []);

  async function handleActivateExisting(e: React.MouseEvent<HTMLButtonElement>) {
    const { name, url } = e.currentTarget.dataset;
    if (!name || !url) return;
    const newInfo: ApkInfo = {
      url,
      fileName: name,
      version: version.trim() || name,
      uploadedAt: Date.now(),
    };
    try {
      await setDoc(doc(db, 'settings', 'apk'), newInfo);
      setInfo(newInfo);
      toast.success('Versi aktif diperbarui');
    } catch {
      toast.error('Gagal mengubah versi aktif');
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      toast.error('File harus berformat .apk');
      e.target.value = '';
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/files', { method: 'POST', body: formData, headers: await authHeaders() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const newInfo: ApkInfo = {
        url: data.url,
        fileName: file.name,
        version: version.trim() || file.name,
        uploadedAt: Date.now(),
      };
      await setDoc(doc(db, 'settings', 'apk'), newInfo);
      setInfo(newInfo);
      toast.success('APK terbaru berhasil diupload');
    } catch {
      toast.error('Gagal upload APK');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Download APK</h1>
        <p className="text-muted-foreground">
          APK aplikasi TV (Adzan Masjid TV) untuk diinstal di Android TV/STB. File yang diupload di sini otomatis
          juga tersimpan di tab File.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Memuat...</p>
      ) : info ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="size-4" />
              Versi terpasang: {info.version}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Diupload {new Date(info.uploadedAt).toLocaleString('id-ID')} &middot; {info.fileName}
            </p>
            <a href={info.url} download={info.fileName}>
              <Button type="button" className="gap-2">
                <Download className="size-4" />
                Unduh APK
              </Button>
            </a>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Belum ada APK yang diupload.</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{info ? 'Ganti versi aktif' : 'Upload APK'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Label versi (opsional), misal: v1.0.14 (2010)</Label>
            <Input
              placeholder="Kosongkan untuk pakai nama file apa adanya"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
          </div>

          {existingApks.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">
                File .apk yang sudah ada di server (tidak perlu upload ulang)
              </Label>
              {existingApks.map((f) => (
                <div key={f.name} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <div className="min-w-0 truncate">
                    {f.name} <span className="text-muted-foreground">({formatSize(f.size)})</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={info?.fileName === f.name ? 'secondary' : 'outline'}
                    data-name={f.name}
                    data-url={f.url}
                    onClick={handleActivateExisting}
                  >
                    {info?.fileName === f.name ? 'Versi aktif' : 'Jadikan versi aktif'}
                  </Button>
                </div>
              ))}
            </div>
          )}

          <input ref={inputRef} type="file" accept=".apk" onChange={handleUpload} className="hidden" />
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? 'Mengupload...' : 'Atau upload file .apk baru'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
