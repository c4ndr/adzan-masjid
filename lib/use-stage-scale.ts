'use client';

import { useEffect, useState } from 'react';

function viewportSize() {
  // document.documentElement.clientWidth/Height lebih bisa diandalkan daripada
  // window.innerWidth/innerHeight — terutama di WebView TV (app adzan-masjid-tv) yang kadang
  // belum selesai layout atau tidak konsisten melaporkan ukuran window sebenarnya.
  const el = document.documentElement;
  const w = el.clientWidth || window.innerWidth;
  const h = el.clientHeight || window.innerHeight;
  return { w, h };
}

// Pasang listener resize/orientation + beberapa retry di awal (TV/WebView kadang baru benar-benar
// selesai layout SESAAT setelah load pertama, misal system bar hilang atau orientasi disesuaikan),
// lalu panggil `update` tiap kali ukuran mungkin berubah.
function watchViewport(update: () => void) {
  update();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
  ro?.observe(document.documentElement);
  const retries = [100, 300, 800, 2000].map((ms) => setTimeout(update, ms));
  return () => {
    window.removeEventListener('resize', update);
    window.removeEventListener('orientationchange', update);
    ro?.disconnect();
    retries.forEach(clearTimeout);
  };
}

// Dipakai buat posisi "fixed; left:center/top:center; translate(-50%,-50%)" -- di sebagian
// WebView TV, left:'50%'/top:'50%' (CSS) dihitung dari "visual viewport" yang bisa beda dari
// document.documentElement.clientWidth/Height (yang kita baca manual di sini dan sudah terbukti
// akurat). Dengan kirim titik tengah dalam PIKSEL LITERAL (bukan string persentase), CSS tidak
// perlu menghitung persentase apa pun lagi.
export function useStageCenter() {
  const [center, setCenter] = useState(() => {
    if (typeof window === 'undefined') return { x: 0, y: 0 };
    const { w, h } = viewportSize();
    return { x: w / 2, y: h / 2 };
  });

  useEffect(
    () =>
      watchViewport(() => {
        const { w, h } = viewportSize();
        setCenter({ x: w / 2, y: h / 2 });
      }),
    []
  );

  return center;
}

// Kanvas tetap 1920x1080, discale UTUH (letterbox, mempertahankan rasio) biar proporsinya
// sama persis di layar ukuran apa pun. Dipakai oleh tema "Kertas Pastel".
export function useStageScale() {
  const [scale, setScale] = useState(() => {
    if (typeof window === 'undefined') return 1;
    const { w, h } = viewportSize();
    return Math.min(w / 1920, h / 1080);
  });

  useEffect(
    () =>
      watchViewport(() => {
        const { w, h } = viewportSize();
        setScale(Math.min(w / 1920, h / 1080));
      }),
    []
  );

  return scale;
}

// Kanvas 1920x1080 di-REGANG agar PAS memenuhi layar tanpa sisa (tidak ada bar kosong
// kiri/kanan/atas/bawah), walau rasio layar sebenarnya bukan pas 16:9. Dipakai oleh sistem 10 tema —
// mayoritas TV sudah 16:9 jadi hampir tidak terlihat beda, tapi menghilangkan sisa jarak di tepi.
export function useStageFillScale() {
  const [scale, setScale] = useState(() => {
    if (typeof window === 'undefined') return { x: 1, y: 1 };
    const { w, h } = viewportSize();
    return { x: w / 1920, y: h / 1080 };
  });

  useEffect(
    () =>
      watchViewport(() => {
        const { w, h } = viewportSize();
        setScale({ x: w / 1920, y: h / 1080 });
      }),
    []
  );

  return scale;
}
