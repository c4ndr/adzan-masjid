'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FileText, Music, Trash2, Video } from 'lucide-react';
import { toast } from 'sonner';

interface FileItem { name: string; url: string; type: 'image' | 'audio' | 'video' | 'other'; size: number }

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
      const res = await fetch('/api/files', { method: 'POST', body: formData });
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
      const res = await fetch(f.url, { method: 'DELETE' });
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
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>File</h1>
        <p style={{ color: '#5B635C' }}>Semua file yang pernah diupload ke folder display (gambar, audio, video, APK, dll).</p>
      </div>

      <input ref={inputRef} type="file" onChange={handleUpload} className="hidden" />
      <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
        {uploading ? 'Mengupload...' : 'Upload file'}
      </Button>

      {loading ? (
        <p className="text-sm" style={{ color: '#5B635C' }}>Memuat...</p>
      ) : files.length === 0 ? (
        <p className="text-sm" style={{ color: '#5B635C' }}>Belum ada file.</p>
      ) : (
        <div className="space-y-2">
          {files.map((f) => (
            <Card key={f.name} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="flex items-center gap-3 py-3">
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border" style={{ borderColor: '#E4E2D9', background: '#F6F5EF' }}>
                  {f.type === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.url} alt={f.name} className="size-full object-cover" />
                  ) : f.type === 'video' ? (
                    <Video className="size-5" style={{ color: '#5B635C' }} />
                  ) : f.type === 'audio' ? (
                    <Music className="size-5" style={{ color: '#5B635C' }} />
                  ) : (
                    <FileText className="size-5" style={{ color: '#5B635C' }} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <a href={f.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium hover:underline" style={{ color: '#1A1D1A' }}>
                    {f.name}
                  </a>
                  <div className="flex items-center gap-2 text-xs" style={{ color: '#5B635C' }}>
                    <Badge variant="secondary" className="text-[10px]">{f.type}</Badge>
                    {formatSize(f.size)}
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => handleDelete(f)}>
                  <Trash2 className="size-4" style={{ color: '#9B2C1F' }} />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
