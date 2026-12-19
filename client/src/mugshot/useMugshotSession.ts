/**
 * Memory-Only Live Mugshot Session Hook (`client/src/mugshot/useMugshotSession.ts`)
 *
 * Feature:
 *   Coordinates explicit consent enforcement, Room 02 webcam capture (`3-2-1` countdown
 *   then immediate camera shutoff), background Nano Banana 2.1 portrait generation,
 *   20-second arrest wait timeout, 3D preset fallback rendering, and Walk Free discard.
 *
 * Use cases:
 *   - Never touch the webcam unless `consent === 'yes'` and player sits in Room 02.
 *   - Keep both the captured frame and generated portrait strictly in memory.
 *   - Discard generated portraits immediately on Walk Free, room exit, or `R` restart.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { MugshotConsent, ScreenId } from '../../../shared/types.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import { requestMugshotPortrait } from '../services/backendApi.js';
import { logCall, logError, logInfo } from '../utils/logger.js';
import { renderPresetMugshotDataUrl } from './renderPresetMugshot.js';

export type MugshotStatus =
  | 'idle'
  | 'capturing'
  | 'generating'
  | 'ready'
  | 'fallback'
  | 'error';

interface UseMugshotSessionOptions {
  consent: MugshotConsent;
  inRoom02Interrogation: boolean;
  screen: ScreenId;
  verdictIsArrested: boolean;
  playerPreset: PlayerPresetId;
}

export interface MugshotSessionResult {
  status: MugshotStatus;
  isCameraOn: boolean;
  countdownSeconds: number | null;
  /** True only while arrested and still waiting up to 20s for background Nano Banana output. */
  isWaitingForPortrait: boolean;
  /** Final portrait data URL to display on the ARRESTED mugshot screens (never used on Walk Free). */
  resolvedPortraitUrl: string | null;
  /** Immediately stops any camera, aborts generation, and wipes memory-only portrait data. */
  discard: () => void;
}

/**
 * Stops every track on a `MediaStream` so the webcam hardware indicator turns off instantly.
 *
 * @param stream - Active `MediaStream` or `null`.
 */
function stopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors during cleanup.
    }
  }
}

/**
 * Captures one single downscaled JPEG frame from an active video element.
 *
 * @param video - Playing `<video>` attached to the webcam stream.
 * @returns Base64 string (without data URL prefix) or `null` if frame dimensions are missing.
 */
function captureSingleJpegBase64(video: HTMLVideoElement): string | null {
  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 480;
  const maxW = CONFIG.MUGSHOT.CAPTURE_MAX_WIDTH;
  const scale = srcW > maxW ? maxW / srcW : 1;
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, dstW, dstH);
  const dataUrl = canvas.toDataURL('image/jpeg', CONFIG.MUGSHOT.CAPTURE_JPEG_QUALITY);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : null;
}

/**
 * Manages the full privacy-safe Checkpoint 5 live mugshot lifecycle.
 *
 * @param options - Consent, Room 02 status, screen, arrest flag, and player preset.
 * @returns Camera overlay state, portrait data URL, waiting flag, and `discard()`.
 */
export function useMugshotSession({
  consent,
  inRoom02Interrogation,
  screen,
  verdictIsArrested,
  playerPreset,
}: UseMugshotSessionOptions): MugshotSessionResult {
  const [status, setStatus] = useState<MugshotStatus>('idle');
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [generatedPortraitUrl, setGeneratedPortraitUrl] = useState<string | null>(null);
  const [fallbackPortraitUrl, setFallbackPortraitUrl] = useState<string | null>(null);
  const [timedOutOnArrest, setTimedOutOnArrest] = useState(false);

  const hasAttemptedCaptureRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const arrestWaitTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearTimers = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (arrestWaitTimerRef.current !== null) {
      window.clearTimeout(arrestWaitTimerRef.current);
      arrestWaitTimerRef.current = null;
    }
  }, []);

  const discard = useCallback(() => {
    logCall('useMugshotSession.discard', {});
    clearTimers();
    stopStreamTracks(streamRef.current);
    streamRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
    hasAttemptedCaptureRef.current = false;
    if (mountedRef.current) {
      setIsCameraOn(false);
      setCountdownSeconds(null);
      setGeneratedPortraitUrl(null);
      setFallbackPortraitUrl(null);
      setTimedOutOnArrest(false);
      setStatus('idle');
    }
  }, [clearTimers]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
      stopStreamTracks(streamRef.current);
      streamRef.current = null;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [clearTimers]);

  // Step 1: Capture ONE frame ONLY when consent === 'yes' AND seated in Room 02.
  useEffect(() => {
    if (!inRoom02Interrogation || hasAttemptedCaptureRef.current) {
      return;
    }
    hasAttemptedCaptureRef.current = true;

    if (consent !== 'yes') {
      logInfo('Mugshot camera skipped (consent not granted)', { consent });
      setStatus('fallback');
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      logInfo('Mugshot camera unavailable in browser; using 3D preset fallback');
      setStatus('fallback');
      return;
    }

    let cancelled = false;

    const runCaptureAndGenerate = async (): Promise<void> => {
      logCall('useMugshotSession.runCaptureAndGenerate', { playerPreset });
      setStatus('capturing');

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        // Permission denied or no webcam — silently switch to 3D preset fallback.
        if (!cancelled && mountedRef.current) {
          logInfo('Webcam permission denied or failed; switching silently to 3D fallback');
          setIsCameraOn(false);
          setCountdownSeconds(null);
          setStatus('fallback');
        }
        return;
      }

      if (cancelled || !mountedRef.current) {
        stopStreamTracks(stream);
        return;
      }

      streamRef.current = stream;
      setIsCameraOn(true);

      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        stopStreamTracks(stream);
        streamRef.current = null;
        if (!cancelled && mountedRef.current) {
          setIsCameraOn(false);
          setCountdownSeconds(null);
          setStatus('fallback');
        }
        return;
      }

      // 3-2-1 countdown before taking the single frame.
      let remaining = CONFIG.MUGSHOT.COUNTDOWN_SECONDS;
      setCountdownSeconds(remaining);

      await new Promise<void>((resolve) => {
        countdownTimerRef.current = window.setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            resolve();
          } else if (!cancelled && mountedRef.current) {
            setCountdownSeconds(remaining);
          }
        }, 1000);
      });

      if (cancelled || !mountedRef.current) {
        stopStreamTracks(stream);
        streamRef.current = null;
        return;
      }

      // Snap ONE frame and turn the camera OFF immediately.
      let frameBase64 = captureSingleJpegBase64(video);
      video.srcObject = null;
      stopStreamTracks(stream);
      streamRef.current = null;
      setIsCameraOn(false);
      setCountdownSeconds(null);

      if (!frameBase64) {
        setStatus('fallback');
        return;
      }

      // Generate in background via Nano Banana 2.1 (memory only).
      setStatus('generating');
      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        const result = await requestMugshotPortrait(
          { imageBase64: frameBase64, mimeType: 'image/jpeg' },
          abortController.signal
        );
        // Immediately drop original photo reference.
        frameBase64 = null;

        if (!cancelled && mountedRef.current && result.portraitBase64) {
          setGeneratedPortraitUrl(`data:${result.mimeType};base64,${result.portraitBase64}`);
          setStatus('ready');
        }
      } catch (error) {
        frameBase64 = null;
        if (!cancelled && mountedRef.current && !abortController.signal.aborted) {
          logError('Background mugshot generation failed; using 3D fallback', error);
          setStatus('fallback');
        }
      } finally {
        frameBase64 = null;
        if (abortRef.current === abortController) {
          abortRef.current = null;
        }
      }
    };

    void runCaptureAndGenerate();

    return () => {
      cancelled = true;
    };
  }, [consent, inRoom02Interrogation, playerPreset]);

  // Step 2: Walk Free — discard any photo immediately, never show it anywhere.
  useEffect(() => {
    if (screen === 'verdict' && !verdictIsArrested) {
      logInfo('Walk Free outcome: discarding mugshot portrait from memory');
      abortRef.current?.abort();
      abortRef.current = null;
      stopStreamTracks(streamRef.current);
      streamRef.current = null;
      setIsCameraOn(false);
      setCountdownSeconds(null);
      setGeneratedPortraitUrl(null);
      setFallbackPortraitUrl(null);
    }
  }, [screen, verdictIsArrested]);

  // Step 3: Arrested — wait up to 20s if Nano Banana is still running, otherwise prepare 3D fallback.
  useEffect(() => {
    if (screen !== 'verdict' || !verdictIsArrested) {
      if (arrestWaitTimerRef.current !== null) {
        window.clearTimeout(arrestWaitTimerRef.current);
        arrestWaitTimerRef.current = null;
      }
      return;
    }

    if (status === 'ready' && generatedPortraitUrl) {
      return;
    }

    if ((status === 'capturing' || status === 'generating') && !timedOutOnArrest) {
      if (arrestWaitTimerRef.current === null) {
        arrestWaitTimerRef.current = window.setTimeout(() => {
          logInfo('Mugshot 20s arrest wait timeout elapsed; switching to 3D preset fallback');
          abortRef.current?.abort();
          abortRef.current = null;
          setTimedOutOnArrest(true);
          setStatus('fallback');
        }, CONFIG.MUGSHOT.ARREST_WAIT_TIMEOUT_MS);
      }
      return;
    }

    if (!fallbackPortraitUrl) {
      setFallbackPortraitUrl(renderPresetMugshotDataUrl(playerPreset));
    }
  }, [
    fallbackPortraitUrl,
    generatedPortraitUrl,
    playerPreset,
    screen,
    status,
    timedOutOnArrest,
    verdictIsArrested,
  ]);

  const isWaitingForPortrait =
    screen === 'verdict' &&
    verdictIsArrested &&
    !generatedPortraitUrl &&
    !timedOutOnArrest &&
    (status === 'capturing' || status === 'generating');

  const resolvedPortraitUrl =
    screen === 'verdict' && verdictIsArrested
      ? generatedPortraitUrl ?? fallbackPortraitUrl
      : null;

  return {
    status,
    isCameraOn,
    countdownSeconds,
    isWaitingForPortrait,
    resolvedPortraitUrl,
    discard,
  };
}
