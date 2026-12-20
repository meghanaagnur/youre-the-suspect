/**
 * Shared Browser AudioContext Manager (`client/src/audio/sharedAudioContext.ts`)
 *
 * Feature:
 *   Maintains ONE page-lifetime `AudioContext` shared across every audio subsystem:
 *   Pull-the-Lamp intro, Hall/Leo Live API audio, muffled eavesdrop TTS, glass knock,
 *   Inspector Moreau Live API audio, microphone AudioWorklet capture, file slam, and
 *   booking-room camera shutter. Never closes the shared context so autoplay unlock
 *   earned during the intro stays active for the entire session.
 *
 * Use cases:
 *   - Unlock audio on the player's first Pull-the-Lamp interaction.
 *   - Resume cleanly whenever entering the Hall, entering the Interrogation Room,
 *     or on any `pointerdown` / `click` / `keydown` if state is not `'running'`.
 *   - Cache AudioWorklet module loading on the shared context so mic capture initializes fast.
 */

import { logCall, logError } from '../utils/logger.js';

/** AudioContext constructor type supporting standard and prefixed browsers. */
type AudioContextCtor = typeof AudioContext;

let sharedContext: AudioContext | null = null;
let globalUnlockInstalled = false;
const workletModulePromises = new Map<string, Promise<void>>();

/**
 * Installs idempotent capture-phase gesture listeners on `window` that lazily
 * create and resume the shared `AudioContext` whenever it is not `'running'`.
 */
export function installGlobalAudioUnlockListeners(): void {
  if (globalUnlockInstalled || typeof window === 'undefined') {
    return;
  }
  globalUnlockInstalled = true;

  const handleUserGesture = (): void => {
    const ctx = sharedContext ?? createContextInternal();
    if (!ctx) {
      return;
    }
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {
        // Silently ignore if the browser keeps audio suspended for this gesture.
      });
    }
  };

  window.addEventListener('pointerdown', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('click', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleUserGesture, { capture: true, passive: true });
}

/**
 * Constructs the singleton `AudioContext` at the device's native sample rate so
 * 24 kHz playback buffers, decoded WAV files, and mic streams all coexist cleanly.
 *
 * @returns Newly created or existing `AudioContext`, or `null` if Web Audio is unavailable.
 */
function createContextInternal(): AudioContext | null {
  if (sharedContext && sharedContext.state !== 'closed') {
    return sharedContext;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    sharedContext = new Ctor();
    logCall('sharedAudioContext.created', {
      state: sharedContext.state,
      sampleRate: sharedContext.sampleRate,
    });
    return sharedContext;
  } catch (error) {
    logError('Unable to create shared AudioContext', error);
    return null;
  }
}

/**
 * Returns the single page-lifetime `AudioContext`, creating it lazily if needed
 * and ensuring global unlock listeners are attached.
 *
 * @returns Shared `AudioContext`, or `null` if Web Audio is unavailable.
 */
export function getSharedAudioContext(): AudioContext | null {
  installGlobalAudioUnlockListeners();
  return createContextInternal();
}

/**
 * Resumes the shared `AudioContext` if it is not currently `'running'`.
 * Bounded by a short timeout so awaiting this before a gesture can never hang startup.
 *
 * @param source - Diagnostic label identifying the caller (e.g., `'intro-lamp'`, `'enter-interrogation'`).
 * @returns Shared `AudioContext`, or `null` if unavailable.
 */
export async function resumeSharedAudioContext(source: string): Promise<AudioContext | null> {
  const ctx = getSharedAudioContext();
  if (!ctx) {
    return null;
  }
  logCall('sharedAudioContext.resume', { source, state: ctx.state });
  if (ctx.state === 'running') {
    return ctx;
  }
  try {
    await Promise.race([
      ctx.resume().catch(() => {
        // Ignore autoplay rejection; next user gesture will retry automatically.
      }),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 400);
      }),
    ]);
  } catch {
    // Never block gameplay transitions if audio resume throws.
  }
  return ctx;
}

/**
 * Ensures the given AudioWorklet module is loaded once on the shared `AudioContext`.
 *
 * @param moduleUrl - Public URL of the AudioWorklet processor script.
 * @returns Shared `AudioContext` with the worklet module registered.
 */
export async function ensureSharedCaptureWorklet(
  moduleUrl = '/pcm-capture-processor.js'
): Promise<AudioContext> {
  const ctx = await resumeSharedAudioContext('capture-worklet');
  if (!ctx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }
  let existing = workletModulePromises.get(moduleUrl);
  if (!existing) {
    existing = ctx.audioWorklet.addModule(moduleUrl).catch((error) => {
      workletModulePromises.delete(moduleUrl);
      throw error;
    });
    workletModulePromises.set(moduleUrl, existing);
  }
  await existing;
  return ctx;
}
