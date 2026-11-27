'use client';

import { useEffect, useRef, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { FileText, Music, Trash2, Video, Folder, FolderPlus, ChevronRight, Home } from 'lucide-react';
import { toast } from 'sonner';

interface FileItem { name: string; url: string; type: 'image' | 'audio' | 'video' | 'other'; size: number }
interface FolderItem { name: string; path: string }

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FilesPage() {
  const { can } = useActiveMembership();
  const canManage = can('manageTvDisplay');
  const [currentFolder, setCurrentFolder] = useState('');
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function loadFolder() {
    setLoading(true);
    fetch(`/api/files?folder=${encodeURIComponent(currentFolder)}`)
      .then((res) => res.json())
      .then((data) => {
        setFolders(data.folders ?? []);
        setFiles(data.files ?? []);
      })
      .catch(() => toast.error('Gagal memuat daftar file'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const t = setTimeout(loadFolder, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFolder]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', currentFolder);
      const res = await fetch('/api/files', { method: 'POST', body: formData });
      if (!res.ok) throw new Error();
      toast.success('File berhasil diupload');
      loadFolder();
    } catch {
      toast.error('Gagal upload file');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleCreateFolder() {
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    try {
      const formData = new FormData();
      formData.append('folder', currentFolder);
      formData.append('newFolderName', newFolderName.trim());
      const res = await fetch('/api/files', { method: 'POST', body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Gagal membuat folder');
      toast.success('Folder dibuat');
      setNewFolderName('');
      setNewFolderOpen(false);
      loadFolder();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat folder');
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleDeleteFile(f: FileItem) {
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

  async function handleDeleteFolder(folder: FolderItem) {
    if (
      !confirm(
        `Hapus folder "${folder.name}" beserta SEMUA isinya (termasuk sub-folder di dalamnya)? Tindakan ini tidak bisa dibatalkan.`
      )
    )
      return;
    try {
      const url = `/api/files/${folder.path.split('/').map(encodeURIComponent).join('/')}`;
      const res = await fetch(url, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setFolders((prev) => prev.filter((item) => item.path !== folder.path));
      toast.success('Folder dihapus');
    } catch {
      toast.error('Gagal menghapus folder');
    }
  }

  const breadcrumbSegments = currentFolder ? currentFolder.split('/') : [];

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>File</h1>
        <p style={{ color: '#5B635C' }}>Semua file yang pernah diupload ke folder display (gambar, audio, video, APK, dll) — bisa dikelompokkan pakai folder.</p>
      </div>

      <div className="flex flex-wrap items-center gap-1 text-sm" style={{ color: '#5B635C' }}>
        <button
          type="button"
          onClick={() => setCurrentFolder('')}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-black/5"
          style={currentFolder === '' ? { color: '#1A1D1A', fontWeight: 600 } : undefined}
        >
          <Home className="size-3.5" /> Beranda
        </button>
        {breadcrumbSegments.map((seg, i) => {
          const segPath = breadcrumbSegments.slice(0, i + 1).join('/');
          const isLast = i === breadcrumbSegments.length - 1;
          return (
            <span key={segPath} className="flex items-center gap-1">
              <ChevronRight className="size-3.5" />
              <button
                type="button"
                onClick={() => setCurrentFolder(segPath)}
                className="rounded px-1.5 py-0.5 hover:bg-black/5"
                style={isLast ? { color: '#1A1D1A', fontWeight: 600 } : undefined}
              >
                {seg}
              </button>
            </span>
          );
        })}
      </div>

      {canManage && (
      <div className="flex flex-wrap gap-2">
        <input ref={inputRef} type="file" onChange={handleUpload} className="hidden" />
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
          {uploading ? 'Mengupload...' : 'Upload file'}
        </Button>

        <Dialog open={newFolderOpen} onOpenChange={setNewFolderOpen}>
          <DialogTrigger render={<Button type="button" variant="outline" />}>
            <FolderPlus className="size-4" /> Folder baru
          </DialogTrigger>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Buat folder baru</DialogTitle>
            </DialogHeader>
            <Input
              placeholder="mis. Foto Kegiatan"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFolder();
              }}
              autoFocus
            />
            <Button
              style={{ background: '#14532D' }}
              disabled={creatingFolder || !newFolderName.trim()}
              onClick={handleCreateFolder}
            >
              {creatingFolder ? 'Membuat...' : 'Buat folder'}
            </Button>
          </DialogContent>
        </Dialog>
      </div>
      )}

      {loading ? (
        <p className="text-sm" style={{ color: '#5B635C' }}>Memuat...</p>
      ) : folders.length === 0 && files.length === 0 ? (
        <p className="text-sm" style={{ color: '#5B635C' }}>Folder ini masih kosong.</p>
      ) : (
        <div className="space-y-2">
          {folders.map((folder) => (
            <Card key={folder.path} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
              <CardContent className="flex items-center gap-3 py-3">
                <button
                  type="button"
                  onClick={() => setCurrentFolder(folder.path)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div
                    className="flex size-12 shrink-0 items-center justify-center rounded-md"
                    style={{ background: '#F6F5EF' }}
                  >
                    <Folder className="size-5" style={{ color: '#B7832B' }} />
                  </div>
                  <span className="truncate text-sm font-medium" style={{ color: '#1A1D1A' }}>{folder.name}</span>
                </button>
                {canManage && (
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteFolder(folder)}>
                    <Trash2 className="size-4" style={{ color: '#9B2C1F' }} />
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}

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
                {canManage && (
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteFile(f)}>
                    <Trash2 className="size-4" style={{ color: '#9B2C1F' }} />
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
