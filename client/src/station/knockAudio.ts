/**
 * Procedural Glass Knock Sound (`client/src/station/knockAudio.ts`)
 *
 * Feature:
 *   Synthesizes a crisp, full-volume double knock on thick observation glass
 *   using a dedicated, unfiltered Web Audio `AudioContext` (never routed through
 *   the 1,200 Hz muffled eavesdrop filter).
 *
 * Use cases:
 *   - Give immediate full-volume tactile audio feedback when the player presses
 *     `[E] Knock on the glass` during Leo's interrogation.
 */

import { getSharedAudioContext } from '../audio/sharedAudioContext.js';
import { logCall, logError } from '../utils/logger.js';

/**
 * Plays a single resonant glass knock (low thud + crisp knuckle tap) at `startTime`.
 *
 * @param ctx - Active unfiltered Web Audio `AudioContext`.
 * @param startTime - Scheduled start time in `ctx.currentTime` seconds.
 * @param gainLevel - Peak amplitude for the knock (`0..1`).
 */
function scheduleKnockThud(ctx: AudioContext, startTime: number, gainLevel: number): void {
  // Low-body resonance through the thick pane.
  const thudOsc = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thudOsc.type = 'triangle';
  thudOsc.frequency.setValueAtTime(175, startTime);
  thudOsc.frequency.exponentialRampToValueAtTime(54, startTime + 0.085);

  thudGain.gain.setValueAtTime(0.0001, startTime);
  thudGain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.006);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.115);

  thudOsc.connect(thudGain);
  thudGain.connect(ctx.destination);
  thudOsc.start(startTime);
  thudOsc.stop(startTime + 0.13);

  // Crisp knuckle-on-glass transient cutting clearly above muffled speech.
  const tapOsc = ctx.createOscillator();
  const tapGain = ctx.createGain();
  tapOsc.type = 'sine';
  tapOsc.frequency.setValueAtTime(920, startTime);
  tapOsc.frequency.exponentialRampToValueAtTime(420, startTime + 0.032);

  tapGain.gain.setValueAtTime(0.0001, startTime);
  tapGain.gain.linearRampToValueAtTime(gainLevel * 0.42, startTime + 0.003);
  tapGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.042);

  tapOsc.connect(tapGain);
  tapGain.connect(ctx.destination);
  tapOsc.start(startTime);
  tapOsc.stop(startTime + 0.05);
}

/**
 * Plays a short double knock sound effect at full volume when the player knocks on the glass.
 */
export function playDoorKnockSound(): void {
  logCall('knockAudio.playDoorKnockSound', { fullVolume: true, filtered: false });
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) {
      return;
    }
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    scheduleKnockThud(ctx, now + 0.01, 0.92);
    scheduleKnockThud(ctx, now + 0.21, 0.82);
  } catch (error) {
    logError('Unable to synthesize knock sound', error);
  }
}
