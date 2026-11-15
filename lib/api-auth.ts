import { NextRequest } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';

export async function requireSignedIn(req: NextRequest): Promise<boolean> {
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return false;

  try {
    await adminAuth.verifyIdToken(token);
    return true;
  } catch {
    return false;
  }
}
