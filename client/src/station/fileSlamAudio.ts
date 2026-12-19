/**
 * Procedural Case-File Table Slam Audio (`client/src/station/fileSlamAudio.ts`)
 *
 * Feature:
 *   Synthesizes a dramatic heavy folder-on-metal-table slam using the Web Audio API
 *   when suspicion escalates into Tier 3 ("Prime suspect").
 *
 * Use cases:
 *   - Trigger an unmistakable audio punctuation alongside the 3D file slam and
 *     CCTV camera shake with zero external MP3 assets.
 */

import { logCall } from '../utils/logger.js';

let sharedAudioCtx: AudioContext | null = null;

/**
 * Returns or initializes a shared browser `AudioContext`.
 *
 * @returns Active `AudioContext` or `null` if unavailable.
 */
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Plays a punchy low-mid table thud + crisp paper folder slap sound.
 */
export function playFileSlamSound(): void {
  logCall('fileSlamAudio.playFileSlamSound', {});
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Heavy desk thump
  const thudOsc = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thudOsc.type = 'triangle';
  thudOsc.frequency.setValueAtTime(125, now);
  thudOsc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
  thudGain.gain.setValueAtTime(0.001, now);
  thudGain.gain.linearRampToValueAtTime(0.55, now + 0.008);
  thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  thudOsc.connect(thudGain);
  thudGain.connect(ctx.destination);
  thudOsc.start(now);
  thudOsc.stop(now + 0.26);

  // Crisp paper-folder slap noise burst
  const bufferSize = Math.floor(ctx.sampleRate * 0.16);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    const env = Math.exp(-i / (ctx.sampleRate * 0.028));
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(920, now);
  filter.Q.setValueAtTime(1.1, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.45, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
}
