'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScanLine } from 'lucide-react';

// Worker qr-scanner disalin manual ke public/ (lihat README paketnya) — lebih aman daripada
// mengandalkan dynamic import bawaan si paket ikut ter-bundle benar oleh Next.js/Turbopack.
const WORKER_PATH = '/qr-scanner-worker.min.js';

interface QrScanButtonProps {
  onScan: (text: string) => void;
  label?: string;
}

// Alternatif scan QR DI DALAM panel (pakai kamera perangkat yang sedang buka panel — laptop
// lewat webcam, HP lewat kamera depan/belakang) — beda dari cara lama (scan pakai aplikasi
// kamera bawaan HP yang buka browser terpisah). Butuh HTTPS (atau localhost) karena browser
// menolak akses kamera (getUserMedia) di koneksi HTTP biasa, kecuali localhost.
export function QrScanButton({ onScan, label = 'Scan QR' }: QrScanButtonProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let scanner: import('qr-scanner').default | null = null;

    import('qr-scanner').then(({ default: QrScanner }) => {
      if (cancelled || !videoRef.current) return;
      QrScanner.WORKER_PATH = WORKER_PATH;
      scanner = new QrScanner(
        videoRef.current,
        (result) => {
          onScan(result.data);
          setOpen(false);
        },
        { highlightScanRegion: true, highlightCodeOutline: true }
      );
      scanner.start().catch(() => {
        if (!cancelled) setError('Tidak bisa mengakses kamera — pastikan sudah mengizinkan akses kamera di browser, atau ketik kode manual saja.');
      });
    });

    return () => {
      cancelled = true;
      scanner?.stop();
      scanner?.destroy();
    };
  }, [open, onScan]);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setError(null);
      }}
    >
      <DialogTrigger render={<Button type="button" variant="outline" />}>
        <ScanLine className="size-4" /> {label}
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan QR dari layar TV</DialogTitle>
        </DialogHeader>
        {error ? (
          <p className="text-sm" style={{ color: '#9B2C1F' }}>{error}</p>
        ) : (
          <video ref={videoRef} className="w-full rounded-md bg-black" muted playsInline />
        )}
      </DialogContent>
    </Dialog>
  );
}
