'use client';

import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Video as VideoIcon } from 'lucide-react';

interface CctvSlideProps {
  streamKey: string;
  name: string;
  deviceToken: string;
  onAdvance: () => void;
  stageItemsCount: number;
}

// Mirip watchdog macet di media-slide.tsx, tapi untuk live HLS: kalau Hls.js lapor error FATAL
// (DVR mati, jaringan putus, dll — lihat Fase 0 plan CCTV soal VPN ke masjid), jangan nyangkut
// selamanya di layar hitam — tunggu sebentar lalu lanjut ke item rotasi berikutnya.
const FATAL_ERROR_ADVANCE_DELAY_MS = 5000;

export function CctvSlide({ streamKey, name, deviceToken, onAdvance, stageItemsCount }: CctvSlideProps) {
  // Dipanggil dengan key={streamKey} oleh caller (ActiveStageOverlay) — ganti kamera = remount
  // bersih, state `errored` otomatis balik ke awal tanpa perlu reset manual di effect/render.
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errored, setErrored] = useState(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // `onAdvance` dari ActiveStageOverlay adalah arrow function baru tiap render (jam TV di
  // app/display/page.tsx update tiap detik → re-render) — kalau dia dipakai langsung sebagai
  // dependency effect di bawah, hls.js dibongkar-pasang ulang TIAP DETIK (persis gejala
  // "kedip-kedip & sering blank hitam" yang dilaporkan). Ref ini memutus keterikatan itu.
  const onAdvanceRef = useRef(onAdvance);
  useEffect(() => {
    onAdvanceRef.current = onAdvance;
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const url = `/api/display/cctv/${encodeURIComponent(streamKey)}/index.m3u8`;

    function fail() {
      setErrored(true);
      clearTimeout(advanceTimerRef.current);
      if (stageItemsCount > 1) advanceTimerRef.current = setTimeout(() => onAdvanceRef.current(), FATAL_ERROR_ADVANCE_DELAY_MS);
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        xhrSetup: (xhr) => xhr.setRequestHeader('Authorization', `Bearer ${deviceToken}`),
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) fail();
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      video.play().catch(() => {});
      return () => {
        hls.destroy();
        clearTimeout(advanceTimerRef.current);
      };
    }

    // Safari/iOS WebView: dukungan HLS native, tidak butuh hls.js. Token lewat header tidak
    // bisa disisipkan di sini (native <video> tidak punya hook xhrSetup) — fallback ini cuma
    // relevan kalau proxy-nya suatu saat dibuka tanpa wajib token; untuk sekarang tetap dicoba
    // supaya tidak diam kosong di perangkat yang kebetulan pakai WebView berbasis Safari.
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      video.play().catch(() => {});
      video.addEventListener('error', fail);
      return () => video.removeEventListener('error', fail);
    }

    fail();
    return () => clearTimeout(advanceTimerRef.current);
    // onAdvance SENGAJA tidak ikut dependency (lihat onAdvanceRef di atas).
  }, [streamKey, deviceToken, stageItemsCount]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#000' }}>
      {errored ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
            color: 'rgba(255,255,255,0.6)',
          }}
        >
          <VideoIcon className="size-20" />
          <p style={{ fontSize: '1.25rem', fontWeight: 500 }}>CCTV {name} tidak tersedia</p>
        </div>
      ) : null}
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay
        // "cover" (bukan "contain") sengaja dipilih -- resolusi kamera DVR ini 960x1080
        // (hampir persegi), jauh dari rasio TV 16:9. "contain" bikin bar hitam lebar
        // kiri-kanan; "cover" isi penuh layar walau sedikit kepotong di tepi gambar.
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: errored ? 'none' : 'block' }}
      />
    </div>
  );
}
