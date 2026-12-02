'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Landmark } from 'lucide-react';
import type { Slide } from '@/lib/types';

interface MediaSlideProps {
  slide: Slide | null;
  upcomingSlide: Slide | null;
  stageItemsCount: number;
  onAdvance: () => void;
  fallbackLogoUrl: string | null;
  mosqueName: string;
}

// Dipakai di panel media layout biasa (ActiveStageOverlay) & kotak media tema "Tema Lengkap" (MediaBox) —
// supaya panel tidak pernah kosong: gambar berikutnya disiapkan dari sekarang, dan kalau media yang
// sedang tampil gagal dimuat, diganti logo/foto masjid (atau ikon generik) alih-alih blank/ikon rusak.
// Video macet buffering (bukan error, bukan ended — browser diam saja) TIDAK memicu <video>
// onError/onEnded sama sekali, jadi tanpa ini layarnya bisa beku selamanya sampai reload
// harian jam 3 pagi (lihat DAILY_RELOAD_HOUR di app/display/page.tsx) — terutama kalau cuma
// 1 video yang di-loop terus-menerus (tidak ada slide lain yang "memaksa" rotasi lanjut).
const STALL_CHECK_INTERVAL_MS = 5000;
const STALL_THRESHOLD_MS = 15000;
const STALL_RETRIES_BEFORE_GIVE_UP = 3;

export function MediaSlide({
  slide,
  upcomingSlide,
  stageItemsCount,
  onAdvance,
  fallbackLogoUrl,
  mosqueName,
}: MediaSlideProps) {
  const [erroredId, setErroredId] = useState<string | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Beri kesempatan lagi tiap kali slide ini jadi aktif (mis. muter balik ke item yang sama
  // setelah sempat gagal) — dicek sinkron pas render, bukan di useEffect, biar tidak ada render
  // ekstra yang bikin telat & diprotes react-hooks/set-state-in-effect.
  const lastSlideIdRef = useRef<string | null | undefined>(undefined);
  if (lastSlideIdRef.current !== slide?.id) {
    lastSlideIdRef.current = slide?.id ?? null;
    if (erroredId !== null) setErroredId(null);
  }

  useEffect(() => () => clearTimeout(advanceTimerRef.current), []);

  // Gambar: browser cache sendiri yang dipakai saat jadi aktif. Video tidak bisa lewat trik ini
  // (di-serve Cache-Control: no-store, lihat app/api/files — supaya Range request seek tidak macet),
  // tapi tag <video preload> tersembunyi di bawah tetap bantu mulai buffering lebih awal.
  useEffect(() => {
    if (!upcomingSlide || upcomingSlide.mediaType !== 'image') return;
    const img = new window.Image();
    img.src = upcomingSlide.mediaUrl;
  }, [upcomingSlide]);

  function handleError() {
    if (!slide || erroredId === slide.id) return;
    setErroredId(slide.id);
    clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(onAdvance, stageItemsCount > 1 ? 3000 : 8000);
  }

  const showMedia = slide && erroredId !== slide.id;

  // Watchdog macet: dicek tiap STALL_CHECK_INTERVAL_MS apakah currentTime video benar-benar
  // maju. Kalau diam lebih dari STALL_THRESHOLD_MS, coba muat ulang di tempat (video.load()
  // + play() lagi — bukan reload halaman penuh). Kalau tetap macet berkali-kali berturutan
  // (STALL_RETRIES_BEFORE_GIVE_UP), anggap videonya memang rusak/sumbernya bermasalah dan
  // perlakukan seperti onError (lewati, lanjut ke slide berikutnya) — supaya tidak nyangkut
  // mengulang loop macet yang sama selamanya.
  useEffect(() => {
    if (!showMedia || slide?.mediaType !== 'video') return;
    let lastTime = -1;
    let lastProgressAt = Date.now();
    let staleRetries = 0;
    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.ended) return;
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        lastProgressAt = Date.now();
        staleRetries = 0;
        return;
      }
      if (Date.now() - lastProgressAt < STALL_THRESHOLD_MS) return;

      staleRetries += 1;
      lastProgressAt = Date.now();
      if (staleRetries > STALL_RETRIES_BEFORE_GIVE_UP) {
        handleError();
        return;
      }
      video.load();
      video.play().catch(() => {});
    }, STALL_CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, [slide?.id, showMedia]);

  // Kotak media (MediaBox/ActiveStageOverlay) selalu rasio 16:9, tapi foto/video yang diupload
  // pengurus jarang pas 16:9 persis. `object-fit: cover` lama memotong banyak sisi media yang
  // rasionya beda jauh dari kotak (kelihatan "zoom in" berlebihan di video); gantinya tampilkan
  // media UTUH lewat `object-fit: contain` (tidak pernah dipotong, berapapun rasionya) di atas
  // lapisan latar supaya kotaknya tidak pernah terasa kosong/kecil kalau ada sisa ruang kosong
  // di kiri-kanan/atas-bawah: untuk gambar, latarnya salinan blur gambar yang sama (murah di GPU,
  // beda dari video kedua yang mahal/berisiko di chipset STB yang GPU-nya rentan — lihat
  // STALL_CHECK di atas); untuk video, latarnya tetap logo/ikon masjid yang sudah ada.
  const imageBackgroundStyle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    filter: 'blur(60px) brightness(0.55)',
    transform: 'scale(1.15)',
  };
  const foregroundStyle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'contain',
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#000' }}>
        {showMedia && slide.mediaType === 'image' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={slide.mediaUrl} alt="" aria-hidden="true" style={imageBackgroundStyle} />
        ) : fallbackLogoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={fallbackLogoUrl}
            alt={mosqueName || 'Logo Masjid'}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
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
            <Landmark className="size-20" />
            {mosqueName && <p style={{ fontSize: '1.25rem', fontWeight: 500 }}>{mosqueName}</p>}
          </div>
        )}
      </div>

      {showMedia &&
        (slide.mediaType === 'video' ? (
          <video
            key={slide.id}
            ref={videoRef}
            src={slide.mediaUrl}
            style={foregroundStyle}
            autoPlay
            muted
            loop={stageItemsCount <= 1}
            playsInline
            onEnded={stageItemsCount > 1 ? onAdvance : undefined}
            onError={handleError}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={slide.mediaUrl} alt={slide.label || 'Slide'} style={foregroundStyle} onError={handleError} />
        ))}

      {upcomingSlide && upcomingSlide.mediaType === 'video' && upcomingSlide.id !== slide?.id && (
        <video
          key={`preload-${upcomingSlide.id}`}
          src={upcomingSlide.mediaUrl}
          preload="auto"
          muted
          playsInline
          style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
        />
      )}
    </div>
  );
}
