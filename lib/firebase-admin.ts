import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const app = getApps().length === 0 ? initializeApp({ projectId: 'adzan-masjid' }) : getApps()[0];

export const adminAuth = getAuth(app);
