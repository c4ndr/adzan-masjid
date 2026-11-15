'use client';

import { useEffect, useRef, useState } from 'react';
import { auth } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface FileItem {
  name: string;
  url: string;
  type: 'image' | 'audio' | 'video' | 'other';
}

interface FilePickerProps {
  accept: string;
  fileType: 'image' | 'audio' | 'video';
  label?: string;
  onSelect: (url: string) => void;
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function FilePicker({ accept, fileType, label = 'Pilih file', onSelect }: FilePickerProps) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function loadFiles() {
    setLoading(true);
    fetch(`/api/files?type=${fileType}`)
      .then((res) => res.json())
      .then((data) => setFiles(data.files ?? []))
      .catch(() => toast.error('Gagal memuat daftar file'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (open) loadFiles();
  }, [open, fileType]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/files', { method: 'POST', body: formData, headers: await authHeaders() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      onSelect(data.url);
      toast.success('File berhasil diupload');
      setOpen(false);
    } catch {
      toast.error('Gagal upload file');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleDelete(f: FileItem) {
    if (!confirm(`Hapus file "${f.name}" dari folder? File yang sedang dipakai juga akan hilang dari tampilan.`)) {
      return;
    }
    try {
      const res = await fetch(f.url, { method: 'DELETE', headers: await authHeaders() });
      if (!res.ok) throw new Error();
      setFiles((prev) => prev.filter((item) => item.name !== f.name));
      toast.success('File dihapus');
    } catch {
      toast.error('Gagal menghapus file');
    }
  }

  function selectExisting(url: string) {
    onSelect(url);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" />}>{label}</DialogTrigger>
      <DialogContent className="max-w-[90vw] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>

        <input ref={inputRef} type="file" accept={accept} onChange={handleUpload} className="hidden" />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? 'Mengupload...' : 'Upload file baru'}
        </Button>

        {loading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : files.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada file di folder.</p>
        ) : fileType === 'image' || fileType === 'video' ? (
          <div className="grid max-h-80 grid-cols-4 gap-2 overflow-y-auto">
            {files.map((f) => (
              <div key={f.name} className="group relative overflow-hidden rounded-md border">
                <button
                  type="button"
                  onClick={() => selectExisting(f.url)}
                  className="block w-full hover:ring-2 hover:ring-primary"
                >
                  {fileType === 'video' ? (
                    <video src={f.url} muted preload="metadata" className="h-20 w-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.url} alt={f.name} className="h-20 w-full object-cover" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(f)}
                  className="absolute right-1 top-1 rounded-md bg-black/60 p-1 opacity-0 group-hover:opacity-100"
                  title="Hapus file"
                >
                  <Trash2 className="size-3.5 text-white" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {files.map((f) => (
              <div key={f.name} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectExisting(f.url)}
                  className="flex-1 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  {f.name}
                </button>
                <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(f)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
