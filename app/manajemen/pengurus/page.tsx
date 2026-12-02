'use client';

import { useEffect, useState } from 'react';
import { useActiveMembership } from '@/lib/manajemen/auth-context';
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
  const { mosqueId, can } = useActiveMembership();

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('viewer');
  const [submitting, setSubmitting] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ email: string; password: string } | null>(null);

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
        body: JSON.stringify({ mosqueId, name: name.trim(), email: email.trim(), role, password: password.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah pengurus');
      const addedEmail = email.trim();
      setName('');
      setEmail('');
      setPassword('');
      setRole('viewer');
      if (data.initialPassword) {
        setPasswordNotice({ email: addedEmail, password: data.initialPassword });
        toast.success('Pengurus ditambahkan — beritahu password awalnya secara manual');
      } else {
        setPasswordNotice(null);
        toast.success('Pengurus ditambahkan (pakai akun yang sudah ada, password tidak berubah)');
      }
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

  async function resetToDefaultPassword(m: MemberRow) {
    if (!confirm(`Reset password "${m.name}" ke password bawaan? Password lamanya (apa pun itu) langsung tidak berlaku.`)) return;
    try {
      const res = await fetch(`/api/manajemen/members/${m.id}/reset-password`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal reset password');
      setPasswordNotice({ email: m.email, password: data.defaultPassword });
      toast.success('Password direset — beritahu password barunya secara manual');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal reset password');
    }
  }

  async function deleteMember(m: MemberRow) {
    if (!confirm(`Hapus "${m.name}" dari daftar pengurus? Akses panelnya langsung dicabut. Tindakan ini tidak bisa dibatalkan.`)) return;
    try {
      const res = await fetch(`/api/manajemen/members/${m.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus pengurus');
      toast.success('Pengurus dihapus');
      loadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus pengurus');
    }
  }

  if (!mosqueId) return <p style={{ color: '#5B635C' }}>Akun ini belum terhubung ke masjid mana pun.</p>;
  if (!can('manageMembers')) {
    return <p style={{ color: '#5B635C' }}>Peran Anda tidak punya akses mengelola Pengurus & Akses.</p>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: '#1A1D1A' }}>Pengurus & Akses</h1>
        <p style={{ color: '#5B635C' }}>Kelola siapa yang punya akses ke panel ini dan perannya.</p>
      </div>

      {/* Password bawaan SELALU tetap "12345678" (DEFAULT_RESET_PASSWORD, lib/manajemen/password.ts)
          -- dipakai setiap kali pengurus baru dibuat tanpa isi password manual, atau lewat
          "Reset ke password bawaan" di bawah. Ditampilkan permanen di sini (bukan cuma sekali
          lewat kartu kuning setelah aksi) atas permintaan pemilik, supaya tidak perlu reset
          dulu buat sekadar mengingat apa password bawaannya. Pemiliknya tetap wajib ganti
          sendiri lewat "Ganti Password" begitu login (mustResetPassword dipaksa true). */}
      <Card style={{ borderColor: '#B0C4B1', background: '#EAF3EA' }}>
        <CardContent className="py-3">
          <p className="text-sm" style={{ color: '#14532D' }}>
            Password bawaan untuk pengurus baru / reset password: <strong className="font-mono">12345678</strong>
          </p>
        </CardContent>
      </Card>

      {passwordNotice && (
        <Card style={{ borderColor: '#B7832B', background: '#FBF0DC' }}>
          <CardContent className="space-y-2 py-4">
            <p className="text-sm font-medium" style={{ color: '#7A4B00' }}>
              Password awal untuk <strong>{passwordNotice.email}</strong> (tampil sekali, belum ada email otomatis) —
              beritahu orangnya secara manual, dan minta ganti sendiri lewat menu &quot;Ganti Password&quot; setelah masuk:
            </p>
            <Input readOnly value={passwordNotice.password} onFocus={(e) => e.currentTarget.select()} className="font-mono" />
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
            <Label>Password awal (opsional)</Label>
            <Input
              type="text"
              placeholder="Kosongkan untuk pakai password bawaan otomatis"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs" style={{ color: '#5B635C' }}>Minimal 8 karakter kalau diisi manual.</p>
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
              <Button variant="outline" size="sm" onClick={() => resetToDefaultPassword(m)}>
                Reset ke password bawaan
              </Button>
              <Button variant="outline" size="sm" onClick={() => deleteMember(m)} style={{ color: '#9B2C1F' }}>
                Hapus
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
