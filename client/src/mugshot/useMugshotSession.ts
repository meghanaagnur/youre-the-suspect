/**
 * Character-Based Arrest Mugshot Session Hook (`client/src/mugshot/useMugshotSession.ts`)
 *
 * Feature:
 *   Zero-webcam arrest mugshot pipeline: when an arrest happens, renders the player's
 *   chosen 3D character facing the camera (head and shoulders, flat flash lighting, plain
 *   grey backdrop), sends that colour image to Nano Banana 2 (`POST /api/mugshot/generate`),
 *   and falls back cleanly to the plain 3D render if generation fails or takes over 15 seconds.
 *
 * Use cases:
 *   - Keep mugshot generation strictly in memory and triggered ONLY on arrest (never on Walk Free).
 *   - Compose the returned portrait inside the existing height-chart + placard mugshot screen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ScreenId } from '../../../shared/types.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { requestMugshotPortrait } from '../services/backendApi.js';
import { logCall, logError, logInfo } from '../utils/logger.js';
import { renderPresetMugshotPair } from './renderPresetMugshot.js';

export type MugshotStatus = 'idle' | 'generating' | 'ready' | 'fallback';

interface UseMugshotSessionOptions {
  /** True as soon as suspicion hits 100 and the arrest closing line starts. */
  isClosingForArrest: boolean;
  screen: ScreenId;
  verdictIsArrested: boolean;
  playerSpec: CharacterSpec;
}

export interface MugshotSessionResult {
  status: MugshotStatus;
  /** True while on the arrested verdict screen waiting up to 15 s for Nano Banana 2. */
  isWaitingForPortrait: boolean;
  /** Final portrait data URL for the ARRESTED mugshot screen (null on Walk Free). */
  resolvedPortraitUrl: string | null;
  /** Immediately aborts any in-flight generation and clears memory-only portrait state. */
  discard: () => void;
}

/**
 * Generates a gritty B&W police mugshot from the player's 3D character upon arrest,
 * with a strict 15-second timeout fallback to the plain 3D character render.
 *
 * @param options - Arrest closing flag, active screen, verdict arrest flag, and player preset.
 * @returns Waiting state, resolved portrait data URL, and `discard()`.
 */
export function useMugshotSession({
  isClosingForArrest,
  screen,
  verdictIsArrested,
  playerSpec,
}: UseMugshotSessionOptions): MugshotSessionResult {
  const [status, setStatus] = useState<MugshotStatus>('idle');
  const [generatedPortraitUrl, setGeneratedPortraitUrl] = useState<string | null>(null);
  const [plainRenderUrl, setPlainRenderUrl] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  const hasStartedForArrestRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearTimeoutHandle = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const discard = useCallback(() => {
    logCall('useMugshotSession.discard', {});
    clearTimeoutHandle();
    abortRef.current?.abort();
    abortRef.current = null;
    hasStartedForArrestRef.current = false;
    if (mountedRef.current) {
      setGeneratedPortraitUrl(null);
      setPlainRenderUrl(null);
      setTimedOut(false);
      setStatus('idle');
    }
  }, [clearTimeoutHandle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeoutHandle();
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [clearTimeoutHandle]);

  const arrestTriggered = isClosingForArrest || (screen === 'verdict' && verdictIsArrested);

  // Trigger 3D character render + Nano Banana 2 generation ONLY when the arrest happens.
  useEffect(() => {
    if (!arrestTriggered || hasStartedForArrestRef.current) {
      return;
    }
    hasStartedForArrestRef.current = true;

    let cancelled = false;

    const runCharacterMugshot = async (): Promise<void> => {
      logCall('useMugshotSession.runCharacterMugshot', { characterId: playerSpec.id });
      const { colorBase64, plainBwDataUrl } = renderPresetMugshotPair(playerSpec);

      if (cancelled || !mountedRef.current) {
        return;
      }

      setPlainRenderUrl(plainBwDataUrl);

      if (!colorBase64) {
        setStatus('fallback');
        return;
      }

      setStatus('generating');
      const abortController = new AbortController();
      abortRef.current = abortController;

      // Enforce 15-second max wait before falling back to the plain 3D character render.
      clearTimeoutHandle();
      timeoutRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        logInfo('Character mugshot exceeded 15 s timeout; using plain 3D render fallback');
        abortController.abort();
        setTimedOut(true);
        setStatus('fallback');
      }, CONFIG.MUGSHOT.ARREST_WAIT_TIMEOUT_MS);

      try {
        const result = await requestMugshotPortrait(
          { imageBase64: colorBase64, mimeType: 'image/png' },
          abortController.signal
        );

        clearTimeoutHandle();

        if (!cancelled && mountedRef.current && !abortController.signal.aborted && result.portraitBase64) {
          setGeneratedPortraitUrl(`data:${result.mimeType};base64,${result.portraitBase64}`);
          setStatus('ready');
        }
      } catch (error) {
        clearTimeoutHandle();
        if (!cancelled && mountedRef.current && !abortController.signal.aborted) {
          logError('Nano Banana 2 character mugshot failed; using plain 3D render', error);
          setStatus('fallback');
        }
      } finally {
        if (abortRef.current === abortController) {
          abortRef.current = null;
        }
      }
    };

    void runCharacterMugshot();

    return () => {
      cancelled = true;
    };
  }, [arrestTriggered, clearTimeoutHandle, playerSpec]);

  // Walk Free: ensure nothing is retained or displayed.
  useEffect(() => {
    if (screen === 'verdict' && !verdictIsArrested) {
      discard();
    }
  }, [discard, screen, verdictIsArrested]);

  const isWaitingForPortrait =
    screen === 'verdict' &&
    verdictIsArrested &&
    !generatedPortraitUrl &&
    !timedOut &&
    status === 'generating';

  const resolvedPortraitUrl =
    screen === 'verdict' && verdictIsArrested
      ? generatedPortraitUrl ?? plainRenderUrl
      : null;

  return {
    status,
    isWaitingForPortrait,
    resolvedPortraitUrl,
    discard,
  };
}
