/**
 * Gapless PCM Audio Player (`client/src/audio/pcmPlayback.ts`)
 *
 * Feature:
 *   Schedules and plays 24 kHz mono Int16 LE PCM audio chunks emitted by Gemini 4 Live
 *   with zero gaps, clean interruption clearing, and live speaking/level callbacks.
 *
 * Use cases:
 *   - Speak Inspector Deshmukh's voice replies smoothly in real time.
 *   - Clear queued buffers immediately when `serverContent.interrupted` arrives.
 *   - Notify the game engine when Inspector audio finishes so the hesitation timer starts accurately.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { base64ToInt16Array, computeRms, int16ToFloat32 } from './pcmUtils.js';

/** Callbacks notifying UI and timers about playback state and amplitude. */
export interface PlaybackCallbacks {
  onSpeakingChange?: (isSpeaking: boolean) => void;
  onLevelChange?: (rms: number) => void;
}

/**
 * Gapless Web Audio queue player for 24 kHz PCM native audio output.
 */
export class PcmAudioPlayer {
  private audioContext: AudioContext | null = null;
  private nextStartTime = 0;
  private activeNodes: Set<AudioBufferSourceNode> = new Set();
  private speaking = false;
  private callbacks: PlaybackCallbacks;
  private levelResetTimer: number | null = null;
  private speakingEndTimer: number | null = null;

  /**
   * Creates a new `PcmAudioPlayer`.
   *
   * @param callbacks - Optional speaking and audio level listeners.
   */
  constructor(callbacks: PlaybackCallbacks = {}) {
    this.callbacks = callbacks;
  }

  /**
   * Lazily initializes or resumes the playback `AudioContext`.
   */
  public async init(): Promise<void> {
    logCall('PcmAudioPlayer.init', { hasContext: Boolean(this.audioContext) });
    if (!this.audioContext) {
      this.audioContext = new AudioContext({
        sampleRate: CONFIG.LIVE_API.OUTPUT_SAMPLE_RATE,
      });
    }
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
  }

  /**
   * Queues a base64-encoded 24 kHz mono PCM chunk for gapless playback.
   *
   * @param base64Pcm - Base64 PCM payload from `serverContent.modelTurn.parts`.
   */
  public enqueueBase64(base64Pcm: string): void {
    if (!this.audioContext) {
      this.audioContext = new AudioContext({
        sampleRate: CONFIG.LIVE_API.OUTPUT_SAMPLE_RATE,
      });
    }
    if (this.audioContext.state === 'suspended') {
      void this.audioContext.resume();
    }

    const int16 = base64ToInt16Array(base64Pcm);
    if (int16.length === 0) {
      return;
    }

    const float32 = int16ToFloat32(int16);
    const buffer = this.audioContext.createBuffer(
      1,
      float32.length,
      CONFIG.LIVE_API.OUTPUT_SAMPLE_RATE
    );
    buffer.copyToChannel(float32, 0);

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);

    const now = this.audioContext.currentTime;
    const startAt = Math.max(now + 0.02, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    if (this.speakingEndTimer !== null) {
      window.clearTimeout(this.speakingEndTimer);
      this.speakingEndTimer = null;
    }

    this.activeNodes.add(source);
    if (!this.speaking) {
      this.speaking = true;
      this.callbacks.onSpeakingChange?.(true);
    }

    const rms = Math.min(1, computeRms(float32) * 3.5);
    this.callbacks.onLevelChange?.(rms);
    if (this.levelResetTimer !== null) {
      window.clearTimeout(this.levelResetTimer);
    }
    this.levelResetTimer = window.setTimeout(() => {
      if (this.activeNodes.size === 0) {
        this.callbacks.onLevelChange?.(0);
      }
    }, Math.ceil(buffer.duration * 1000) + 120);

    source.onended = () => {
      this.activeNodes.delete(source);
      if (this.activeNodes.size === 0) {
        if (this.speakingEndTimer !== null) {
          window.clearTimeout(this.speakingEndTimer);
        }
        // Brief grace window avoids firing idle mid-sentence between streaming PCM chunks.
        this.speakingEndTimer = window.setTimeout(() => {
          this.speakingEndTimer = null;
          if (this.activeNodes.size === 0 && this.speaking) {
            this.speaking = false;
            this.callbacks.onLevelChange?.(0);
            this.callbacks.onSpeakingChange?.(false);
          }
        }, 120);
      }
    };

    source.start(startAt);
  }

  /**
   * Immediately halts all queued and active audio nodes (used on interruption or exit).
   */
  public clear(): void {
    logCall('PcmAudioPlayer.clear', { activeNodeCount: this.activeNodes.size });
    for (const node of this.activeNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeNodes.clear();
    this.nextStartTime = this.audioContext?.currentTime ?? 0;
    if (this.levelResetTimer !== null) {
      window.clearTimeout(this.levelResetTimer);
      this.levelResetTimer = null;
    }
    if (this.speakingEndTimer !== null) {
      window.clearTimeout(this.speakingEndTimer);
      this.speakingEndTimer = null;
    }
    if (this.speaking) {
      this.speaking = false;
      this.callbacks.onSpeakingChange?.(false);
    }
    this.callbacks.onLevelChange?.(0);
  }

  /**
   * Reports whether any Inspector audio chunk is currently playing or scheduled.
   *
   * @returns True if playback is active.
   */
  public isPlaying(): boolean {
    return this.activeNodes.size > 0 || this.speaking;
  }

  /**
   * Stops playback and permanently closes the underlying `AudioContext`.
   */
  public dispose(): void {
    logCall('PcmAudioPlayer.dispose', {});
    this.clear();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close();
    }
    this.audioContext = null;
  }
}
