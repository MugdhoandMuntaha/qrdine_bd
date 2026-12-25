'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import jsQR from 'jsqr';
import {
  X,
  Zap,
  ZapOff,
  SwitchCamera,
  ImagePlus,
  Camera,
  AlertCircle,
  ArrowRight,
  Loader2,
  RotateCcw,
} from 'lucide-react';

export function resolveScannedDestination(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const qrMatch = trimmed.match(/\/q\/([^/?#]+)/);
  if (qrMatch?.[1]) {
    try {
      return `/q/${encodeURIComponent(decodeURIComponent(qrMatch[1]))}`;
    } catch {
      return `/q/${encodeURIComponent(qrMatch[1])}`;
    }
  }

  if (/^\/(r|track)\//i.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.startsWith('/r/') || parsed.pathname.startsWith('/track/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // Not a full URL — treat as plain QR code token below
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return `/q/${encodeURIComponent(trimmed)}`;
  }

  return null;
}

type ScannerState = 'starting' | 'scanning' | 'unavailable' | 'denied';

interface QrScannerViewProps {
  mode?: 'page' | 'modal';
  onClose?: () => void;
  onDetected?: (destination: string, raw: string) => void;
}

export function QrScannerView({ mode = 'modal', onClose, onDetected }: QrScannerViewProps) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const detectedRef = useRef(false);
  const lastScanRef = useRef(0);

  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [state, setState] = useState<ScannerState>('starting');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryNonce, setRetryNonce] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [decodingPhoto, setDecodingPhoto] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const stopStream = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleClose = useCallback(() => {
    stopStream();
    if (onClose) {
      onClose();
    } else if (mode === 'page') {
      if (window.history.length > 1) router.back();
      else router.push('/');
    }
  }, [mode, onClose, router, stopStream]);

  const handleRawCode = useCallback(
    (raw: string): boolean => {
      const dest = resolveScannedDestination(raw);
      if (!dest) {
        showToast('Not a QR Dine table code');
        return false;
      }
      detectedRef.current = true;
      try {
        navigator.vibrate?.(50);
      } catch {
        // vibrate unsupported
      }
      stopStream();
      if (onDetectedRef.current) {
        onDetectedRef.current(dest, raw);
      } else {
        router.push(dest);
      }
      return true;
    },
    [router, showToast, stopStream]
  );

  useEffect(() => {
    let cancelled = false;
    detectedRef.current = false;
    setErrorMsg(null);

    const startCamera = async () => {
      stopStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setState('unavailable');
        setErrorMsg(
          'Live camera requires HTTPS or localhost. Tap "Take Photo / Upload QR" to scan with your phone camera.'
        );
        return;
      }

      setState('starting');
      try {
        const requestWithTimeout = async (constraints: MediaStreamConstraints) => {
          let timeoutId: number | null = null;
          try {
            return await Promise.race([
              navigator.mediaDevices.getUserMedia(constraints),
              new Promise<MediaStream>((_, reject) => {
                timeoutId = window.setTimeout(() => {
                  reject(new Error('CAMERA_TIMEOUT'));
                }, 8000);
              }),
            ]);
          } finally {
            if (timeoutId !== null) window.clearTimeout(timeoutId);
          }
        };

        let stream: MediaStream;
        try {
          stream = await requestWithTimeout({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          const errName = constraintErr instanceof DOMException ? constraintErr.name : '';
          if (errName === 'OverconstrainedError' || errName === 'NotFoundError') {
            stream = await requestWithTimeout({
              video: true,
              audio: false,
            });
          } else {
            throw constraintErr;
          }
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps.torch));
        } else {
          setTorchSupported(false);
        }

        const video = videoRef.current;
        if (!video) return;
        video.setAttribute('playsinline', 'true');
        video.setAttribute('autoplay', 'true');
        video.muted = true;
        video.srcObject = stream;
        video.play().catch(() => {});

        setState('scanning');

        const scanLoop = (now: number) => {
          if (cancelled || detectedRef.current) return;
          rafRef.current = window.requestAnimationFrame(scanLoop);

          if (now - lastScanRef.current < 140) return;
          lastScanRef.current = now;

          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || v.readyState < v.HAVE_ENOUGH_DATA || !v.videoWidth || !v.videoHeight) {
            return;
          }

          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
          const w = Math.max(1, Math.round(v.videoWidth * scale));
          const h = Math.max(1, Math.round(v.videoHeight * scale));
          if (c.width !== w) c.width = w;
          if (c.height !== h) c.height = h;

          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(v, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const result = jsQR(imageData.data, w, h, { inversionAttempts: 'dontInvert' });
          if (result?.data) {
            const ok = handleRawCode(result.data);
            if (!ok) {
              // Give a short pause so the same invalid code doesn't spam toasts
              lastScanRef.current = now + 1200;
            }
          }
        };

        rafRef.current = window.requestAnimationFrame(scanLoop);
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        const message = err instanceof Error ? err.message : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setState('denied');
          setErrorMsg(
            'Camera permission was denied. Allow camera access in your browser settings, or take a photo of the QR code.'
          );
        } else if (message === 'CAMERA_TIMEOUT') {
          setState('unavailable');
          setErrorMsg(
            'Camera took too long to respond. Tap Retry Camera or Take Photo.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setState('unavailable');
          setErrorMsg(
            'Camera is in use by another app. Close it and tap Retry Camera, or take a photo of the QR code.'
          );
        } else {
          setState('unavailable');
          setErrorMsg(
            'No camera available right now. Take a photo of the table QR code or enter it below.'
          );
        }
      }
    };

    const startTimer = window.setTimeout(() => {
      void startCamera();
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      stopStream();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [facingMode, retryNonce, handleRawCode, stopStream]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      showToast('Flashlight unavailable on this device');
    }
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingPhoto(true);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
      });
      URL.revokeObjectURL(url);

      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));

      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        showToast('Could not read image');
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      const code = jsQR(data.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (!code?.data) {
        showToast('No QR code found in that photo');
        return;
      }
      handleRawCode(code.data);
    } catch {
      showToast('Could not read that photo');
    } finally {
      setDecodingPhoto(false);
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleRawCode(manualCode);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Scanner"
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {/* Hidden canvas & photo input */}
      <canvas ref={canvasRef} className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoSelected}
        className="hidden"
      />

      {/* Live Video Layer */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        onLoadedMetadata={() => {
          videoRef.current?.play().catch(() => {});
        }}
        className="absolute inset-0 h-full w-full object-cover opacity-100"
      />

      {/* Dim Viewfinder Mask when scanning */}
      {state === 'scanning' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="relative h-[248px] w-[248px] rounded-[24px]"
            style={{ boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.52)' }}
          >
            {/* Corner Reticles */}
            <span className="absolute -left-0.5 -top-0.5 h-9 w-9 rounded-tl-[24px] border-l-[3.5px] border-t-[3.5px] border-[#0A84FF]" />
            <span className="absolute -right-0.5 -top-0.5 h-9 w-9 rounded-tr-[24px] border-r-[3.5px] border-t-[3.5px] border-[#0A84FF]" />
            <span className="absolute -bottom-0.5 -left-0.5 h-9 w-9 rounded-bl-[24px] border-b-[3.5px] border-l-[3.5px] border-[#0A84FF]" />
            <span className="absolute -bottom-0.5 -right-0.5 h-9 w-9 rounded-br-[24px] border-b-[3.5px] border-r-[3.5px] border-[#0A84FF]" />
          </div>
        </div>
      )}

      {/* Clear Liquid Glass Top Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-[calc(14px+env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close scanner"
          data-refract="0.8"
          className="apple-glass-clear apple-glass-dim flex h-10 w-10 items-center justify-center rounded-full border text-white transition active:scale-95"
        >
          <X className="h-5 w-5" strokeWidth={2} />
        </button>

        <div
          data-refract="0.6"
          className="apple-glass-clear apple-glass-dim rounded-full border px-4 py-1.5 text-[14px] font-semibold tracking-[-0.01em] text-white"
        >
          Scan Table QR
        </div>

        <div className="flex items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
              data-refract="0.8"
              className="apple-glass-clear apple-glass-dim flex h-10 w-10 items-center justify-center rounded-full border text-white transition active:scale-95"
            >
              {torchOn ? <Zap className="h-4.5 w-4.5 text-[#FFD60A]" /> : <ZapOff className="h-4.5 w-4.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
            aria-label="Switch camera"
            data-refract="0.8"
            className="apple-glass-clear apple-glass-dim flex h-10 w-10 items-center justify-center rounded-full border text-white transition active:scale-95"
          >
            <SwitchCamera className="h-4.5 w-4.5" strokeWidth={1.85} />
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div className="pointer-events-none relative z-20 mt-4 flex justify-center px-4">
          <div className="apple-glass-clear apple-glass-dim inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium text-white">
            <AlertCircle className="h-4 w-4 text-[#FF9F0A]" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Center Status / Fallback Card when not actively scanning */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        {state === 'starting' && (
          <div className="flex flex-col items-center gap-3 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#0A84FF]" />
            <p className="text-[14px] text-white/80">Opening camera…</p>
          </div>
        )}

        {(state === 'unavailable' || state === 'denied') && (
          <div className="w-full max-w-[360px] space-y-4 rounded-[22px] border border-white/15 bg-[#1D1D20]/95 p-5 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A84FF]/15 text-[#409CFF]">
              <Camera className="h-6 w-6" strokeWidth={1.85} />
            </div>
            <div>
              <p className="text-[16px] font-semibold text-white">
                {state === 'denied' ? 'Camera Access Blocked' : 'Use Camera Photo'}
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-white/70">{errorMsg}</p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={decodingPhoto}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0071EC] px-4 text-[14px] font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
              >
                {decodingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {decodingPhoto ? 'Reading QR…' : 'Take Photo / Upload QR'}
              </button>

              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[12px] border border-white/15 bg-white/10 px-4 text-[13px] font-semibold text-white transition hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Camera
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter QR code…"
                aria-label="Enter QR code manually"
                className="min-h-[40px] flex-1 rounded-[10px] border border-white/15 bg-white/10 px-3 text-[13px] text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-[#0A84FF]"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                aria-label="Open code"
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[10px] bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-40"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Clear Liquid Glass Bottom Pill */}
      <div className="relative z-10 flex justify-center px-4 pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div
          data-refract="0.8"
          className="apple-glass-clear apple-glass-dim flex items-center gap-3 rounded-full border py-2 pl-4 pr-2 text-white"
        >
          <span className="text-[13px] font-medium text-white/95">
            {state === 'scanning' ? 'Point camera at table QR' : 'Scan from photo'}
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={decodingPhoto}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/20 px-3.5 text-[12px] font-semibold text-white transition hover:bg-white/30 active:scale-95 disabled:opacity-50"
          >
            {decodingPhoto ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" strokeWidth={2} />
            )}
            Photo
          </button>
        </div>
      </div>
    </div>
  );
}
