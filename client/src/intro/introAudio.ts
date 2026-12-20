/**
 * Intro Procedural Web Audio Synthesizer (`client/src/intro/introAudio.ts`)
 *
 * Feature:
 *   Lightweight zero-asset Web Audio engine generating the subtle electrical hum,
 *   mechanical pull-switch click, and 3-burst filament sputter/buzz synced to the
 *   Pull-the-Lamp intro animation.
 *
 * Use cases:
 *   - Unlock browser audio cleanly on the player's first lamp drag/click/key gesture.
 *   - Play tactile mechanical feedback without loading external MP3/WAV files.
 *   - Fade out and dispose the `AudioContext` cleanly so zero sound leaks into the game.
 */

import { logCall } from '../utils/logger.js';

/** AudioContext constructor type supporting standard and prefixed browsers. */
type AudioContextCtor = typeof AudioContext;

/**
 * Procedural Web Audio synthesizer powering the Pull-the-Lamp intro sequence.
 */
export class IntroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private humOscLow: OscillatorNode | null = null;
  private humOscHigh: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private disposed = false;

  /**
   * Attempts to initialize and start a very faint ambient electrical hum.
   * Remains silent without throwing if browser autoplay policy keeps audio suspended.
   */
  public tryStartAmbientHum(): void {
    logCall('IntroAudioEngine.tryStartAmbientHum', { disposed: this.disposed });
    if (this.disposed) {
      return;
    }
    try {
      const ctx = this.ensureContext();
      if (!ctx) {
        return;
      }
      this.ensureHumNodes(ctx);
      if (ctx.state === 'running' && this.humGain) {
        this.humGain.gain.setTargetAtTime(0.012, ctx.currentTime, 0.25);
      }
    } catch {
      // Autoplay/audio hardware restrictions should never block the intro UI.
    }
  }

  /**
   * Must be called inside a user gesture handler (`pointerdown`, `click`, or `keydown`)
   * to unlock browser Web Audio and bring up the subtle ambient room hum.
   */
  public unlockAndBoostHum(): void {
    logCall('IntroAudioEngine.unlockAndBoostHum', { disposed: this.disposed });
    if (this.disposed) {
      return;
    }
    try {
      const ctx = this.ensureContext();
      if (!ctx) {
        return;
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {
          // Silently ignore if the browser rejects resuming audio.
        });
      }
      this.ensureHumNodes(ctx);
      if (this.humGain) {
        this.humGain.gain.setTargetAtTime(0.016, ctx.currentTime, 0.14);
      }
    } catch {
      // Ignore audio failures so the intro remains playable silently.
    }
  }

  /**
   * Plays a crisp mechanical pull-switch `"click"` using a short band-passed noise
   * burst layered with a fast pitch-dropping sine transient.
   */
  public playPullClick(): void {
    logCall('IntroAudioEngine.playPullClick', { disposed: this.disposed });
    if (this.disposed) {
      return;
    }
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) {
        return;
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;

      // Crisp metallic snap noise burst (18 ms)
      const noiseBuf = this.ensureNoiseBuffer(ctx);
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(2600, now);
      bandpass.Q.setValueAtTime(2.5, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.28, now + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

      noiseSrc.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.025);

      // Mechanical spring-switch transient (22 ms)
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.022);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(0.24, now + 0.0015);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // Ignore audio synthesis errors.
    }
  }

  /**
   * Schedules three short filament sputter/buzz bursts synced to the lamp's
   * dim startup flickers (`0–80 ms`, `170–300 ms`, `410–520 ms`), then warms
   * the steady ambient lamp hum at `680 ms`.
   */
  public playFlickerBuzz(): void {
    logCall('IntroAudioEngine.playFlickerBuzz', { disposed: this.disposed });
    if (this.disposed) {
      return;
    }
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) {
        return;
      }
      const now = ctx.currentTime;
      const bursts: Array<{ start: number; end: number; peak: number }> = [
        { start: 0.0, end: 0.08, peak: 0.09 },
        { start: 0.17, end: 0.3, peak: 0.12 },
        { start: 0.41, end: 0.52, peak: 0.08 },
      ];

      const noiseBuf = this.ensureNoiseBuffer(ctx);

      for (const burst of bursts) {
        const t0 = now + burst.start;
        const t1 = now + burst.end;

        // 120 Hz mains filament buzz
        const saw = ctx.createOscillator();
        saw.type = 'sawtooth';
        saw.frequency.setValueAtTime(120, t0);

        const sawFilter = ctx.createBiquadFilter();
        sawFilter.type = 'bandpass';
        sawFilter.frequency.setValueAtTime(480, t0);
        sawFilter.Q.setValueAtTime(1.8, t0);

        const sawGain = ctx.createGain();
        sawGain.gain.setValueAtTime(0.0001, t0);
        sawGain.gain.linearRampToValueAtTime(burst.peak, t0 + 0.01);
        sawGain.gain.setValueAtTime(burst.peak * 0.72, t1 - 0.015);
        sawGain.gain.exponentialRampToValueAtTime(0.0001, t1);

        saw.connect(sawFilter);
        sawFilter.connect(sawGain);
        sawGain.connect(this.masterGain);
        saw.start(t0);
        saw.stop(t1 + 0.01);

        // High-frequency crackle noise
        const crackle = ctx.createBufferSource();
        crackle.buffer = noiseBuf;
        const crackleFilter = ctx.createBiquadFilter();
        crackleFilter.type = 'bandpass';
        crackleFilter.frequency.setValueAtTime(1200, t0);
        crackleFilter.Q.setValueAtTime(1.4, t0);

        const crackleGain = ctx.createGain();
        crackleGain.gain.setValueAtTime(0.0001, t0);
        crackleGain.gain.linearRampToValueAtTime(burst.peak * 0.55, t0 + 0.008);
        crackleGain.gain.exponentialRampToValueAtTime(0.0001, t1);

        crackle.connect(crackleFilter);
        crackleFilter.connect(crackleGain);
        crackleGain.connect(this.masterGain);
        crackle.start(t0);
        crackle.stop(t1 + 0.01);
      }

      // Gently warm steady filament hum once the lamp catches
      this.ensureHumNodes(ctx);
      if (this.humGain) {
        this.humGain.gain.setTargetAtTime(0.022, now + 0.68, 0.18);
      }
    } catch {
      // Ignore audio synthesis errors.
    }
  }

  /**
   * Idempotently fades out the master bus over 240 ms, stops active oscillators,
   * and closes the `AudioContext` so zero audio bleeds into TitleScreen or gameplay.
   */
  public fadeOutAndDispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    logCall('IntroAudioEngine.fadeOutAndDispose', {});

    const ctx = this.ctx;
    const master = this.masterGain;
    const low = this.humOscLow;
    const high = this.humOscHigh;

    this.ctx = null;
    this.masterGain = null;
    this.humGain = null;
    this.humOscLow = null;
    this.humOscHigh = null;
    this.noiseBuffer = null;

    if (!ctx) {
      return;
    }
    try {
      const now = ctx.currentTime;
      if (master) {
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      }
      window.setTimeout(() => {
        try {
          low?.stop();
          high?.stop();
        } catch {
          // Oscillators may already be stopped.
        }
        try {
          if (ctx.state !== 'closed') {
            void ctx.close().catch(() => {});
          }
        } catch {
          // Ignore close errors.
        }
      }, 280);
    } catch {
      try {
        if (ctx.state !== 'closed') {
          void ctx.close().catch(() => {});
        }
      } catch {
        // Ignore close errors.
      }
    }
  }

  /**
   * Lazily constructs the shared `AudioContext` and master `GainNode`.
   *
   * @returns Active `AudioContext` or null if unsupported.
   */
  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      return this.ctx;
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
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.85, ctx.currentTime);
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.masterGain = master;
    return ctx;
  }

  /**
   * Ensures the continuous subtle 55 Hz + 110 Hz low-passed electrical hum oscillators exist.
   *
   * @param ctx - Active `AudioContext`.
   */
  private ensureHumNodes(ctx: AudioContext): void {
    if (this.humOscLow || !this.masterGain) {
      return;
    }
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, ctx.currentTime);

    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    const oscLow = ctx.createOscillator();
    oscLow.type = 'sine';
    oscLow.frequency.setValueAtTime(55, ctx.currentTime);

    const oscHigh = ctx.createOscillator();
    oscHigh.type = 'triangle';
    oscHigh.frequency.setValueAtTime(110, ctx.currentTime);

    const highTrim = ctx.createGain();
    highTrim.gain.setValueAtTime(0.32, ctx.currentTime);

    oscLow.connect(filter);
    oscHigh.connect(highTrim);
    highTrim.connect(filter);
    filter.connect(humGain);
    humGain.connect(this.masterGain);

    oscLow.start(ctx.currentTime);
    oscHigh.start(ctx.currentTime);

    this.humOscLow = oscLow;
    this.humOscHigh = oscHigh;
    this.humGain = humGain;
  }

  /**
   * Lazily creates a short cached white-noise buffer for mechanical clicks and crackle.
   *
   * @param ctx - Active `AudioContext`.
   * @returns Reusable 0.25 s mono white-noise `AudioBuffer`.
   */
  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) {
      return this.noiseBuffer;
    }
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}
