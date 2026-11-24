'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';

export interface Membership {
  mosqueId: string;
  mosqueName: string;
  role: 'chair' | 'treasurer' | 'secretary' | 'tv_operator' | 'viewer';
}

interface ManajemenUser {
  id: string;
  name: string;
  email: string;
  mustResetPassword: boolean;
}

interface ManajemenAuthValue {
  user: ManajemenUser | null;
  memberships: Membership[];
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const ManajemenAuthContext = createContext<ManajemenAuthValue | null>(null);

export function ManajemenAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ManajemenUser | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/manajemen/auth/me');
      if (!res.ok) {
        setUser(null);
        setMemberships([]);
        return;
      }
      const data = await res.json();
      setUser(data.user);
      setMemberships(data.memberships);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(refresh, 0);
    return () => clearTimeout(id);
  }, [refresh]);

  async function login(email: string, password: string) {
    const res = await fetch('/api/manajemen/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal masuk');
    await refresh();
  }

  async function logout() {
    await fetch('/api/manajemen/auth/logout', { method: 'POST' });
    setUser(null);
    setMemberships([]);
  }

  return (
    <ManajemenAuthContext.Provider value={{ user, memberships, loading, refresh, login, logout }}>
      {children}
    </ManajemenAuthContext.Provider>
  );
}

export function useManajemenAuth() {
  const ctx = useContext(ManajemenAuthContext);
  if (!ctx) throw new Error('useManajemenAuth must be used within ManajemenAuthProvider');
  return ctx;
}
