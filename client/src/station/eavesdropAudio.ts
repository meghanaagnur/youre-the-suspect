/**
 * Muffled Eavesdrop Web Audio Engine (`client/src/station/eavesdropAudio.ts`)
 *
 * Feature:
 *   Manages parallel background prefetching, in-memory WAV caching, and Web Audio
 *   playback of Gemini 3.8 Flash-Lite TTS lines for Leo's interrogation:
 *   - Routes every line through a 1,200 Hz low-pass `BiquadFilterNode` to simulate
 *     speech muffled through the thick observation glass.
 *   - Scales volume smoothly by distance to the glass (`0.7` within 1 m, fading
 *     linearly to `0` at 4 m), or holds a fixed `0.5` while seated on the bench.
 *   - Never throws or blocks the scene: failed/late lines or suspended AudioContexts
 *     cleanly fall back to silent captions on original timing.
 *
 * Use cases:
 *   - Pre-generate all lines in parallel during Leo's walk-in to the room.
 *   - Play each spoken line in lockstep with its eavesdrop caption.
 *   - Stop cleanly on knock, room entry, map open, restart (`R`), or unmount.
 */

import { CONFIG } from '../../../shared/config.js';
import type { TtsSpeaker } from '../../../shared/types.js';
import { getSharedAudioContext } from '../audio/sharedAudioContext.js';
import { requestEavesdropLineAudio } from '../services/backendApi.js';
import { logCall, logError } from '../utils/logger.js';

/** Single line queued for parallel background TTS prefetching. */
export interface EavesdropPrefetchItem {
  id: string;
  speaker: TtsSpeaker;
  text: string;
}

/** Internal cache entry tracking synthesis and decode status for one line ID. */
interface CachedAudioEntry {
  status: 'loading' | 'ready' | 'failed';
  buffer?: AudioBuffer;
  promise?: Promise<AudioBuffer | null>;
}

/** Result returned when attempting to start a decoded eavesdrop audio buffer. */
export interface PlayBufferResult {
  started: boolean;
  durationSec: number;
}

/**
 * Computes target eavesdrop audio volume from listener distance to the glass wall
 * and bench seating state, strictly using `CONFIG.EAVESDROP`.
 *
 * @param distanceToGlass - Horizontal distance in meters from player to the 6 m glass wall.
 * @param isSeatedOnBench - True when the player is seated in `[E] Sit and watch` view.
 * @returns Gain value in `[0, CONFIG.EAVESDROP.MAX_AUDIO_VOLUME]`.
 */
export function computeEavesdropVolume(
  distanceToGlass: number,
  isSeatedOnBench: boolean
): number {
  if (isSeatedOnBench) {
    return CONFIG.EAVESDROP.BENCH_AUDIO_VOLUME;
  }
  const fullDist = CONFIG.EAVESDROP.AUDIO_FULL_VOLUME_DISTANCE;
  const silentDist = CONFIG.EAVESDROP.AUDIO_SILENT_DISTANCE;
  const maxVol = CONFIG.EAVESDROP.MAX_AUDIO_VOLUME;

  if (distanceToGlass <= fullDist) return maxVol;
  if (distanceToGlass >= silentDist) return 0;
  return maxVol * (1 - (distanceToGlass - fullDist) / (silentDist - fullDist));
}

/**
 * Decodes a base64-encoded audio payload into a standalone `ArrayBuffer`.
 *
 * @param base64 - Raw base64 string returned by `POST /api/tts/line`.
 * @returns Decoded byte buffer suitable for `AudioContext.decodeAudioData`.
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Self-contained Web Audio engine handling parallel TTS prefetch, glass muffling,
 * distance/bench volume attenuation, and zero-freeze playback guards.
 */
export class EavesdropAudioEngine {
  private ctx: AudioContext | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeStopFlag: { cancelled: boolean } | null = null;
  private cache = new Map<string, CachedAudioEntry>();
  private prefetchAbort: AbortController | null = null;
  private lastDistance = 99;
  private lastSeated = false;
  private lastAudible = true;
  private disposed = false;
  private unlockBound = () => this.unlockAudio();

  /**
   * Attaches lightweight window gesture listeners to unlock Web Audio playback smoothly.
   */
  constructor() {
    window.addEventListener('pointerdown', this.unlockBound, { passive: true });
    window.addEventListener('keydown', this.unlockBound, { passive: true });
  }

  /**
   * Lazily initializes the shared `AudioContext`, 1,200 Hz low-pass filter, and gain node.
   *
   * @returns Ready `AudioContext` instance, or `null` if Web Audio is unavailable.
   */
  private ensureGraph(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx && this.filterNode && this.gainNode) {
      return this.ctx;
    }
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) {
        return null;
      }
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = CONFIG.EAVESDROP.AUDIO_LOWPASS_HZ;
      filter.Q.value = CONFIG.EAVESDROP.AUDIO_LOWPASS_Q;

      const gain = ctx.createGain();
      const initialVol = this.lastAudible
        ? computeEavesdropVolume(this.lastDistance, this.lastSeated)
        : 0;
      gain.gain.value = initialVol;

      filter.connect(gain);
      gain.connect(ctx.destination);

      this.ctx = ctx;
      this.filterNode = filter;
      this.gainNode = gain;
      return ctx;
    } catch (error) {
      logError('Unable to initialize eavesdrop AudioContext', error);
      return null;
    }
  }

  /**
   * Attempts to resume a suspended `AudioContext` on user interaction.
   */
  private unlockAudio(): void {
    if (this.disposed) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Updates real-time muffled eavesdrop volume smoothly with anti-click ramping.
   *
   * @param distanceToGlass - Current distance (m) from the player to the glass wall.
   * @param isSeatedOnBench - True when seated in the fixed bench-watch camera.
   * @param audible - False when map modal is open or player has left Hall exploration.
   */
  public setListenerState(
    distanceToGlass: number,
    isSeatedOnBench: boolean,
    audible: boolean
  ): void {
    this.lastDistance = distanceToGlass;
    this.lastSeated = isSeatedOnBench;
    this.lastAudible = audible;

    if (!this.ctx || !this.gainNode) return;
    const target = audible ? computeEavesdropVolume(distanceToGlass, isSeatedOnBench) : 0;
    try {
      this.gainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    } catch {
      this.gainNode.gain.value = target;
    }
  }

  /**
   * Synthesizes and decodes all supplied interrogation lines in parallel (bounded pool)
   * in chronological order while caching decoded `AudioBuffer` objects in memory.
   *
   * @param items - Ordered list of lines (`shared`, `no-knock`, `knock`, reaction).
   */
  public prefetchLines(items: EavesdropPrefetchItem[]): void {
    if (this.disposed || items.length === 0) return;

    this.cancelPrefetch();
    const controller = new AbortController();
    this.prefetchAbort = controller;

    logCall('eavesdropAudio.prefetchLines', {
      lineCount: items.length,
      concurrency: CONFIG.EAVESDROP.TTS_PREFETCH_CONCURRENCY,
      lowpassHz: CONFIG.EAVESDROP.AUDIO_LOWPASS_HZ,
    });

    const ctx = this.ensureGraph();
    if (!ctx) return;

    // Seed every entry as loading immediately so callers can safely await in-flight promises.
    const queue: Array<{
      item: EavesdropPrefetchItem;
      resolve: (buf: AudioBuffer | null) => void;
    }> = [];

    for (const item of items) {
      if (this.cache.get(item.id)?.status === 'ready') continue;
      let resolver: (buf: AudioBuffer | null) => void = () => {};
      const promise = new Promise<AudioBuffer | null>((resolve) => {
        resolver = resolve;
      });
      this.cache.set(item.id, { status: 'loading', promise });
      queue.push({ item, resolve: resolver });
    }

    let cursor = 0;
    const workerCount = Math.min(CONFIG.EAVESDROP.TTS_PREFETCH_CONCURRENCY, queue.length);

    const runWorker = async (): Promise<void> => {
      while (!controller.signal.aborted && !this.disposed) {
        const myIndex = cursor;
        cursor += 1;
        if (myIndex >= queue.length) return;

        const { item, resolve } = queue[myIndex];
        const lineAbort = new AbortController();
        const timeoutId = window.setTimeout(() => {
          lineAbort.abort();
        }, CONFIG.EAVESDROP.TTS_REQUEST_TIMEOUT_MS);

        const onParentAbort = () => lineAbort.abort();
        controller.signal.addEventListener('abort', onParentAbort, { once: true });

        try {
          const response = await requestEavesdropLineAudio(
            { speaker: item.speaker, text: item.text },
            lineAbort.signal
          );
          if (controller.signal.aborted || this.disposed) {
            this.cache.set(item.id, { status: 'failed' });
            resolve(null);
            continue;
          }
          const arrayBuf = base64ToArrayBuffer(response.audioBase64);
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          this.cache.set(item.id, { status: 'ready', buffer: decoded });
          resolve(decoded);
        } catch (error) {
          if (!controller.signal.aborted) {
            logError('Eavesdrop line TTS prefetch failed; line will fall back to captions', error, {
              lineId: item.id,
              speaker: item.speaker,
            });
          }
          this.cache.set(item.id, { status: 'failed' });
          resolve(null);
        } finally {
          window.clearTimeout(timeoutId);
          controller.signal.removeEventListener('abort', onParentAbort);
        }
      }
    };

    for (let i = 0; i < workerCount; i += 1) {
      void runWorker();
    }
  }

  /**
   * Returns a cached `AudioBuffer` immediately if ready, or waits briefly up to `maxWaitMs`
   * if still in flight. Never throws or blocks beyond `maxWaitMs`.
   *
   * @param lineId - Unique timeline line ID.
   * @param maxWaitMs - Maximum bounded wait in milliseconds.
   * @returns Decoded `AudioBuffer`, or `null` to trigger caption-only fallback timing.
   */
  public async waitForLineReady(
    lineId: string,
    maxWaitMs = CONFIG.EAVESDROP.LINE_AUDIO_WAIT_MS
  ): Promise<AudioBuffer | null> {
    const entry = this.cache.get(lineId);
    if (!entry || entry.status === 'failed') return null;
    if (entry.status === 'ready' && entry.buffer) return entry.buffer;
    if (!entry.promise || maxWaitMs <= 0) return null;

    return new Promise<AudioBuffer | null>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, maxWaitMs);

      entry.promise?.then((buf) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(buf);
        }
      });
    });
  }

  /**
   * Returns a decoded buffer synchronously if already cached, without waiting.
   *
   * @param lineId - Unique timeline line ID.
   * @returns Ready `AudioBuffer` or `null`.
   */
  public getCachedBuffer(lineId: string): AudioBuffer | null {
    const entry = this.cache.get(lineId);
    return entry?.status === 'ready' && entry.buffer ? entry.buffer : null;
  }

  /**
   * Plays a decoded buffer through the 1,200 Hz low-pass eavesdrop chain.
   * Guarded against suspended AudioContexts so a blocked browser context never stalls the scene.
   *
   * @param buffer - Decoded `AudioBuffer` to play.
   * @param onEnded - Callback invoked once natural playback completes (ignored on manual stop).
   * @returns `{ started, durationSec }`.
   */
  public playBuffer(buffer: AudioBuffer, onEnded: () => void): PlayBufferResult {
    this.stopCurrent();
    const ctx = this.ensureGraph();
    if (!ctx || !this.filterNode) {
      return { started: false, durationSec: buffer.duration };
    }

    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }

    // Only skip audio if the context is closed; otherwise schedule on the shared unlocked context.
    if (ctx.state === 'closed') {
      return { started: false, durationSec: buffer.duration };
    }

    this.setListenerState(this.lastDistance, this.lastSeated, this.lastAudible);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.filterNode);

    const stopFlag = { cancelled: false };
    this.activeSource = source;
    this.activeStopFlag = stopFlag;

    source.onended = () => {
      if (this.activeSource === source) {
        this.activeSource = null;
        this.activeStopFlag = null;
      }
      source.disconnect();
      if (!stopFlag.cancelled) {
        onEnded();
      }
    };

    try {
      source.start(0);
      return { started: true, durationSec: buffer.duration };
    } catch (error) {
      logError('Failed to start eavesdrop audio buffer', error);
      this.activeSource = null;
      this.activeStopFlag = null;
      source.disconnect();
      return { started: false, durationSec: buffer.duration };
    }
  }

  /**
   * Immediately stops any currently playing line without triggering its `onEnded` callback.
   */
  public stopCurrent(): void {
    if (this.activeStopFlag) {
      this.activeStopFlag.cancelled = true;
      this.activeStopFlag = null;
    }
    if (this.activeSource) {
      const source = this.activeSource;
      this.activeSource = null;
      try {
        source.stop(0);
      } catch {
        // Source may have already finished.
      }
      source.disconnect();
    }
  }

  /**
   * Aborts any in-flight prefetch batch without closing the AudioContext.
   */
  public cancelPrefetch(): void {
    if (this.prefetchAbort) {
      this.prefetchAbort.abort();
      this.prefetchAbort = null;
    }
  }

  /**
   * Clears cached line buffers and aborts any in-flight prefetching (e.g., on restart `R`).
   */
  public resetCache(): void {
    this.cancelPrefetch();
    this.stopCurrent();
    this.cache.clear();
  }

  /**
   * Permanently tears down listeners, fetches, playback, and filter nodes
   * WITHOUT closing the shared `AudioContext`.
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('pointerdown', this.unlockBound);
    window.removeEventListener('keydown', this.unlockBound);
    this.resetCache();
    try {
      this.filterNode?.disconnect();
      this.gainNode?.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    this.ctx = null;
    this.filterNode = null;
    this.gainNode = null;
  }
}
