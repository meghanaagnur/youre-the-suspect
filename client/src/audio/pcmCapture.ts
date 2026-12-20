/**
 * Microphone PCM Capture Engine (`client/src/audio/pcmCapture.ts`)
 *
 * Feature:
 *   Captures microphone input using an `AudioWorkletNode` (`/pcm-capture-processor.js`)
 *   and streams 16 kHz mono Int16 LE PCM chunks strictly while Push-to-Talk is held.
 *
 * Use cases:
 *   - Request microphone permission once on entering the interrogation room.
 *   - Gate audio streaming cleanly on button press/release (zero background leakage).
 *   - Emit live RMS volume for tactile mic meter feedback.
 */

import { logCall, logError } from '../utils/logger.js';
import { arrayBufferToBase64 } from './pcmUtils.js';

/** Callback invoked for each base64 PCM audio frame during Push-to-Talk. */
export type PcmChunkCallback = (base64Pcm: string) => void;

/** Callback invoked with normalized microphone RMS level in `[0, 1]`. */
export type AudioLevelCallback = (rms: number) => void;

/**
 * Manages browser microphone access and Push-to-Talk PCM frame streaming.
 */
export class PcmMicCapture {
  private audioContext: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private onChunk: PcmChunkCallback | null = null;
  private onLevel: AudioLevelCallback | null = null;
  private isInitialized = false;
  private isTransmitting = false;

  /**
   * Requests microphone access and prepares the AudioWorklet graph in paused mode.
   * Safe to call multiple times; subsequent calls reuse the active graph.
   */
  public async init(): Promise<void> {
    logCall('PcmMicCapture.init', { alreadyInitialized: this.isInitialized });
    if (this.isInitialized) {
      if (this.audioContext?.state === 'suspended') {
        await this.audioContext.resume();
      }
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      this.audioContext = new AudioContext();
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      await this.audioContext.audioWorklet.addModule('/pcm-capture-processor.js');
      this.sourceNode = this.audioContext.createMediaStreamSource(this.stream);
      this.workletNode = new AudioWorkletNode(this.audioContext, 'pcm-capture-processor');

      this.workletNode.port.onmessage = (event: MessageEvent<{ pcmBuffer?: ArrayBuffer; rms?: number }>) => {
        if (!this.isTransmitting) {
          return;
        }
        const { pcmBuffer, rms } = event.data ?? {};
        if (typeof rms === 'number' && this.onLevel) {
          this.onLevel(Math.min(1, rms * 4));
        }
        if (pcmBuffer && pcmBuffer.byteLength > 0 && this.onChunk) {
          this.onChunk(arrayBufferToBase64(pcmBuffer));
        }
      };

      // Route through a silent gain node so the AudioWorklet pulls frames without echoing mic audio.
      const silentGain = this.audioContext.createGain();
      silentGain.gain.value = 0;
      this.sourceNode.connect(this.workletNode);
      this.workletNode.connect(silentGain);
      silentGain.connect(this.audioContext.destination);

      this.isInitialized = true;
    } catch (error) {
      logError('Failed to initialize microphone capture', error);
      throw error;
    }
  }

  /**
   * Reports whether microphone capture is initialized and ready to stream synchronously.
   *
   * @returns True when the AudioWorklet graph is ready.
   */
  public isReady(): boolean {
    return this.isInitialized && this.workletNode !== null;
  }

  /**
   * Begins emitting 16 kHz PCM chunks to the supplied callbacks while PTT is held.
   *
   * @param onChunk - Handler receiving Base64-encoded PCM chunks.
   * @param onLevel - Optional handler receiving normalized mic RMS level.
   */
  public startTransmitting(onChunk: PcmChunkCallback, onLevel?: AudioLevelCallback): void {
    logCall('PcmMicCapture.startTransmitting', { initialized: this.isInitialized });
    if (!this.isInitialized || !this.workletNode) {
      return;
    }
    if (this.audioContext?.state === 'suspended') {
      void this.audioContext.resume();
    }
    this.onChunk = onChunk;
    this.onLevel = onLevel ?? null;
    this.isTransmitting = true;
    this.workletNode.port.postMessage({ active: true });
  }

  /**
   * Stops emitting microphone audio immediately on Push-to-Talk release.
   */
  public stopTransmitting(): void {
    logCall('PcmMicCapture.stopTransmitting', { wasTransmitting: this.isTransmitting });
    this.isTransmitting = false;
    this.workletNode?.port.postMessage({ active: false });
    this.onLevel?.(0);
    this.onChunk = null;
    this.onLevel = null;
  }

  /**
   * Releases microphone tracks and closes the capture AudioContext.
   */
  public dispose(): void {
    logCall('PcmMicCapture.dispose', {});
    this.stopTransmitting();
    this.workletNode?.disconnect();
    this.sourceNode?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close();
    }
    this.workletNode = null;
    this.sourceNode = null;
    this.stream = null;
    this.audioContext = null;
    this.isInitialized = false;
  }
}
