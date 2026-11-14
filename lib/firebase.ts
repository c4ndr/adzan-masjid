import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBrx5fEWWuluy8K44aqzPBuLc8UHpzYs3I',
  authDomain: 'adzan-masjid.firebaseapp.com',
  projectId: 'adzan-masjid',
  storageBucket: 'adzan-masjid.firebasestorage.app',
  messagingSenderId: '768864996803',
  appId: '1:768864996803:web:2d3440d658c6cc926b4176',
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const auth = getAuth(app);
export const db = getFirestore(app);
