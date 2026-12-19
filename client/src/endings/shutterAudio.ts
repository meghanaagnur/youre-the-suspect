/**
 * Camera Shutter Sound Synthesizer (`client/src/endings/shutterAudio.ts`)
 *
 * Feature:
 *   Synthesizes a crisp mechanical SLR camera shutter `*CLICK*` using the browser
 *   Web Audio API without external audio files.
 *
 * Use cases:
 *   - Fire synchronized with the white camera flash between the Mugshot Wall hold
 *     and the ARRESTED + THE TRUTH split screen.
 */

import { logCall } from '../utils/logger.js';

/**
 * Plays a brief two-stage mechanical camera shutter click sound.
 * Fails silently if browser autoplay policy blocks Web Audio creation.
 */
export function playShutterSound(): void {
  logCall('shutterAudio.playShutterSound', {});
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Stage 1: sharp white-noise curtain burst.
    const bufferLength = Math.floor(ctx.sampleRate * 0.09);
    const noiseBuffer = ctx.createBuffer(1, bufferLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferLength; i += 1) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.016));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.Q.setValueAtTime(1.1, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.45, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    // Stage 2: subtle mechanical mirror/shutter thump.
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.065);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);

    // Stage 3: second trailing click (closing curtain).
    const click2 = ctx.createBufferSource();
    click2.buffer = noiseBuffer;
    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(0.28, now + 0.085);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.165);
    click2.connect(filter);
    filter.connect(gain2);
    gain2.connect(ctx.destination);
    click2.start(now + 0.085);

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 350);
  } catch {
    // Autoplay or audio-device restrictions should never break the visual ending.
  }
}
