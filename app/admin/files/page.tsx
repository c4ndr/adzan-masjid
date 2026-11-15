'use client';

import { useEffect, useRef, useState } from 'react';
import { auth } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FileText, Music, Trash2, Video } from 'lucide-react';
import { toast } from 'sonner';

interface FileItem {
  name: string;
  url: string;
  type: 'image' | 'audio' | 'video' | 'other';
  size: number;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function FilesPage() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function loadFiles() {
    setLoading(true);
    fetch('/api/files')
      .then((res) => res.json())
      .then((data) => setFiles(data.files ?? []))
      .catch(() => toast.error('Gagal memuat daftar file'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadFiles();
  }, []);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/files', { method: 'POST', body: formData, headers: await authHeaders() });
      if (!res.ok) throw new Error();
      toast.success('File berhasil diupload');
      loadFiles();
    } catch {
      toast.error('Gagal upload file');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleDelete(f: FileItem) {
    if (!confirm(`Hapus file "${f.name}"? File yang sedang dipakai di tampilan juga akan hilang.`)) return;
    try {
      const res = await fetch(f.url, { method: 'DELETE', headers: await authHeaders() });
      if (!res.ok) throw new Error();
      setFiles((prev) => prev.filter((item) => item.name !== f.name));
      toast.success('File dihapus');
    } catch {
      toast.error('Gagal menghapus file');
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">File</h1>
        <p className="text-muted-foreground">
          Semua file yang pernah diupload ke folder display (gambar, audio, video, APK, dll).
        </p>
      </div>

      <input ref={inputRef} type="file" onChange={handleUpload} className="hidden" />
      <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
        {uploading ? 'Mengupload...' : 'Upload file'}
      </Button>

      {loading ? (
        <p className="text-sm text-muted-foreground">Memuat...</p>
      ) : files.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada file.</p>
      ) : (
        <div className="space-y-2">
          {files.map((f) => (
            <Card key={f.name}>
              <CardContent className="flex items-center gap-3 py-3">
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                  {f.type === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.url} alt={f.name} className="size-full object-cover" />
                  ) : f.type === 'video' ? (
                    <Video className="size-5 text-muted-foreground" />
                  ) : f.type === 'audio' ? (
                    <Music className="size-5 text-muted-foreground" />
                  ) : (
                    <FileText className="size-5 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {f.name}
                  </a>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="text-[10px]">
                      {f.type}
                    </Badge>
                    {formatSize(f.size)}
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => handleDelete(f)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
