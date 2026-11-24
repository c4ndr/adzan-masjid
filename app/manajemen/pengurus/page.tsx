'use client';

import { useEffect, useState } from 'react';
import { useManajemenAuth } from '@/lib/manajemen/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

type Role = 'chair' | 'treasurer' | 'secretary' | 'tv_operator' | 'viewer';

const ROLE_LABELS: Record<Role, string> = {
  chair: 'Ketua',
  treasurer: 'Bendahara',
  secretary: 'Sekretaris',
  tv_operator: 'Operator TV',
  viewer: 'Pengurus (lihat)',
};

interface MemberRow {
  id: string;
  role: Role;
  isActive: boolean;
  name: string;
  email: string;
  lastLoginAt: string | null;
}

export default function PengurusPage() {
  const { memberships } = useManajemenAuth();
  const mosqueId = (memberships.find((m) => m.role === 'chair') ?? memberships[0])?.mosqueId;

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('viewer');
  const [submitting, setSubmitting] = useState(false);
  const [lastLink, setLastLink] = useState<string | null>(null);

  function loadMembers() {
    if (!mosqueId) return;
    setLoading(true);
    fetch(`/api/manajemen/members?mosqueId=${mosqueId}`)
      .then((res) => res.json())
      .then((data) => setMembers(data.members ?? []))
      .catch(() => toast.error('Gagal memuat daftar pengurus'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const id = setTimeout(loadMembers, 0);
    return () => clearTimeout(id);
  }, [mosqueId]);

  async function handleAdd() {
    if (!mosqueId || !name.trim() || !email.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/manajemen/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mosqueId, name: name.trim(), email: email.trim(), role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah pengurus');
      setName('');
      setEmail('');
      setRole('viewer');
      setLastLink(data.passwordResetLink);
      toast.success('Pengurus ditambahkan — bagikan tautan atur password ke orangnya');
      loadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah pengurus');
    } finally {
      setSubmitting(false);
    }
  }

  async function updateMember(id: string, data: Partial<{ role: Role; isActive: boolean }>) {
    try {
      const res = await fetch(`/api/manajemen/members/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan perubahan');
      loadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan perubahan');
    }
  }

  async function generateResetLink(id: string) {
    try {
      const res = await fetch(`/api/manajemen/members/${id}/password-reset-link`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat tautan');
      setLastLink(data.passwordResetLink);
      toast.success('Tautan dibuat — bagikan manual ke pengurusnya (belum ada email otomatis)');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat tautan');
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Pengurus & Akses</h1>
        <p style={{ color: '#5B635C' }}>Kelola siapa yang punya akses ke panel ini dan perannya.</p>
      </div>

      {lastLink && (
        <Card style={{ borderColor: '#B7832B', background: '#FBF0DC' }}>
          <CardContent className="space-y-2 py-4">
            <p className="text-sm font-medium" style={{ color: '#7A4B00' }}>
              Tautan atur password (tampil sekali, belum ada email otomatis) — salin dan kirim manual:
            </p>
            <Input readOnly value={lastLink} onFocus={(e) => e.currentTarget.select()} />
          </CardContent>
        </Card>
      )}

      <Card style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
        <CardHeader>
          <CardTitle className="text-base">Tambah pengurus</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Peran</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            style={{ background: '#14532D' }}
            disabled={submitting || !name.trim() || !email.trim()}
            onClick={handleAdd}
          >
            Tambah
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {loading && <p style={{ color: '#5B635C' }}>Memuat...</p>}
        {!loading && members.length === 0 && <p style={{ color: '#5B635C' }}>Belum ada pengurus.</p>}
        {members.map((m) => (
          <Card key={m.id} style={{ borderColor: '#E4E2D9', borderRadius: 16 }}>
            <CardContent className="flex flex-wrap items-center gap-3 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium" style={{ color: '#1A1D1A' }}>{m.name}</p>
                <p className="text-sm" style={{ color: '#5B635C' }}>{m.email}</p>
              </div>
              <Select value={m.role} onValueChange={(v) => updateMember(m.id, { role: v as Role })}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Switch checked={m.isActive} onCheckedChange={(v) => updateMember(m.id, { isActive: v })} />
                <span className="text-sm" style={{ color: '#5B635C' }}>{m.isActive ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => generateResetLink(m.id)}>
                Buat tautan reset password
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
