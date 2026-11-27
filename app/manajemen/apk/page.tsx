'use client';

import { useEffect, useRef, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Download, Smartphone } from 'lucide-react';
import { toast } from 'sonner';

interface ApkRelease { id: string; fileName: string; version: string; uploadedAt: string; url: string }
interface FileItem { name: string; url: string; size: number }

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ApkPage() {
  const { mosqueId, can } = useActiveMembership();

  const [release, setRelease] = useState<ApkRelease | null>(null);
  const [existingApks, setExistingApks] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [version, setVersion] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!mosqueId) return;
    fetch(`/api/manajemen/apk-release?mosqueId=${mosqueId}`)
      .then((res) => res.json())
      .then((data) => setRelease(data.release))
      .finally(() => setLoading(false));
    // Tab File & tab ini pakai folder upload yang sama — tampilkan file .apk yang sudah ada
    // di sana (misal pernah diupload lewat /manajemen/files) supaya bisa dijadikan versi aktif
    // tanpa upload ulang.
    fetch('/api/files?type=other')
      .then((res) => res.json())
      .then((data) => setExistingApks((data.files ?? []).filter((f: FileItem) => f.name.toLowerCase().endsWith('.apk'))))
      .catch(() => {});
  }, [mosqueId]);

  async function activate(fileName: string, url: string) {
    if (!mosqueId) return;
    // url berupa "/api/files/<nama>" — filePath yang disimpan cuma namanya.
    const filePath = url.replace(/^\/api\/files\//, '');
    try {
      const res = await fetch('/api/manajemen/apk-release', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mosqueId, filePath, fileName, version: version.trim() || fileName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengubah versi aktif');
      setRelease(data.release);
      toast.success('Versi aktif diperbarui');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah versi aktif');
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !mosqueId) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      toast.error('File harus berformat .apk');
      e.target.value = '';
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/files', { method: 'POST', body: formData });
      if (!res.ok) throw new Error();
      const data = await res.json();
      await activate(file.name, data.url);
    } catch {
      toast.error('Gagal upload APK');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('manageTvDisplay')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses ke menu ini.</p>;
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Download APK</h1>
        <p style={{ color: '#5B635C' }}>
          APK aplikasi TV (Adzan Masjid TV) untuk diinstal di Android TV/STB. File yang diupload di sini
          otomatis juga tersimpan di menu File.
        </p>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: '#5B635C' }}>Memuat...</p>
      ) : release ? (
        <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="size-4" />
              Versi terpasang: {release.version}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs" style={{ color: '#5B635C' }}>
              Diupload {new Date(release.uploadedAt).toLocaleString('id-ID')} &middot; {release.fileName}
            </p>
            <a href={release.url} download={release.fileName}>
              <Button type="button" className="gap-2" style={{ background: '#14532D' }}>
                <Download className="size-4" />
                Unduh APK
              </Button>
            </a>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada APK yang diupload.</p>
      )}

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader><CardTitle className="text-base">{release ? 'Ganti versi aktif' : 'Upload APK'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Label versi (opsional), misal: v1.0.14</Label>
            <Input placeholder="Kosongkan untuk pakai nama file apa adanya" value={version} onChange={(e) => setVersion(e.target.value)} />
          </div>

          {existingApks.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs" style={{ color: '#5B635C' }}>File .apk yang sudah ada di server (tidak perlu upload ulang)</Label>
              {existingApks.map((f) => (
                <div key={f.name} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm" style={{ borderColor: '#E4E2D9' }}>
                  <div className="min-w-0 truncate">
                    {f.name} <span style={{ color: '#5B635C' }}>({formatSize(f.size)})</span>
                  </div>
                  <Button type="button" size="sm" variant={release?.fileName === f.name ? 'secondary' : 'outline'} onClick={() => activate(f.name, f.url)}>
                    {release?.fileName === f.name ? 'Versi aktif' : 'Jadikan versi aktif'}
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
