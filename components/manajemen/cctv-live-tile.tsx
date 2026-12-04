'use client';

import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { VideoOff } from 'lucide-react';

interface CctvLiveTileProps {
  cameraId: string;
  name: string;
}

// Tile monitoring admin (/manajemen/cctv) — beda dari CctvSlide (TV): auth lewat sesi login
// biasa (cookie), jadi tidak perlu xhrSetup token seperti di components/display/cctv-slide.tsx.
export function CctvLiveTile({ cameraId, name }: CctvLiveTileProps) {
  // Dipanggil dengan key={c.id} oleh caller (grid monitoring) — satu instance = satu kamera
  // tetap, cameraId tidak pernah berubah selama instance ini hidup.
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const url = `/api/manajemen/cctv-cameras/${cameraId}/stream/index.m3u8`;

    if (Hls.isSupported()) {
      const hls = new Hls();
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) setErrored(true);
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      video.play().catch(() => {});
      return () => hls.destroy();
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      video.play().catch(() => {});
      return;
    }

    setErrored(true);
  }, [cameraId]);

  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', background: '#000', borderRadius: 12, overflow: 'hidden' }}>
      {errored ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            color: 'rgba(255,255,255,0.6)',
          }}
        >
          <VideoOff className="size-8" />
          <p className="text-xs">Stream tidak tersedia</p>
        </div>
      ) : null}
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', display: errored ? 'none' : 'block' }}
      />
      <p
        className="absolute bottom-0 left-0 right-0 truncate px-2 py-1 text-xs text-white"
        style={{ background: 'linear-gradient(transparent, rgba(0,0,0,0.6))' }}
      >
        {name}
      </p>
    </div>
  );
}
