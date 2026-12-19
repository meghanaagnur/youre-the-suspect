/**
 * Procedural Door Knock Sound (`client/src/station/knockAudio.ts`)
 *
 * Feature:
 *   Synthesizes a crisp double wooden-door knock using the Web Audio API with
 *   zero external sound files.
 *
 * Use cases:
 *   - Give immediate tactile audio feedback when the player presses `[E] Knock`
 *     outside Interrogation Room 01.
 */

import { logCall, logError } from '../utils/logger.js';

/**
 * Plays a single muffled wooden thud at `startTime` on the supplied AudioContext.
 *
 * @param ctx - Active Web Audio `AudioContext`.
 * @param startTime - Scheduled start time in `ctx.currentTime` seconds.
 * @param gainLevel - Peak amplitude for the thud.
 */
function scheduleKnockThud(ctx: AudioContext, startTime: number, gainLevel: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(165, startTime);
  osc.frequency.exponentialRampToValueAtTime(52, startTime + 0.085);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + 0.13);
}

/**
 * Plays a short double knock sound effect when the player knocks on Door 01.
 */
export function playDoorKnockSound(): void {
  logCall('knockAudio.playDoorKnockSound', {});
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    scheduleKnockThud(ctx, now + 0.01, 0.55);
    scheduleKnockThud(ctx, now + 0.21, 0.48);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch (error) {
    logError('Unable to synthesize knock sound', error);
  }
}
