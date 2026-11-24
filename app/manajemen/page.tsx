import { redirect } from 'next/navigation';

// Dashboard (bagian 6.1 PRD) belum dibangun — itu Tahap 3. Untuk sekarang arahkan ke
// halaman yang sudah ada.
export default function ManajemenRootPage() {
  redirect('/manajemen/pengurus');
}
