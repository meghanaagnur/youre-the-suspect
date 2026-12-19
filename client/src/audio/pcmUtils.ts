/**
 * PCM Audio Conversion Utilities (`client/src/audio/pcmUtils.ts`)
 *
 * Feature:
 *   Pure binary conversion helpers between Base64, Int16 little-endian PCM,
 *   and Web Audio API Float32 samples, plus RMS volume calculation.
 *
 * Use cases:
 *   - Encode 16 kHz mic `Int16Array` chunks to base64 for Gemini Live API input.
 *   - Decode 24 kHz base64 PCM chunks returned by Gemini Live API for speaker playback.
 *   - Compute smooth RMS energy values to animate voice visualizers.
 */

/**
 * Converts an `ArrayBuffer` of PCM bytes to a Base64 string.
 *
 * @param buffer - Raw binary audio buffer.
 * @returns Base64-encoded string suitable for Live API JSON transport.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Decodes a Base64 string containing 16-bit little-endian PCM into an `Int16Array`.
 *
 * @param base64 - Base64-encoded PCM audio payload from Gemini Live API.
 * @returns Typed `Int16Array` of mono audio samples.
 */
export function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

/**
 * Normalizes 16-bit signed PCM samples (`[-32768, 32767]`) into Float32 (`[-1, 1]`).
 *
 * @param pcm - Input `Int16Array` mono samples.
 * @returns `Float32Array` suitable for `AudioBuffer.copyToChannel`.
 */
export function int16ToFloat32(pcm: Int16Array): Float32Array<ArrayBuffer> {
  const float32 = new Float32Array(new ArrayBuffer(pcm.length * 4));
  for (let i = 0; i < pcm.length; i += 1) {
    float32[i] = pcm[i] < 0 ? pcm[i] / 0x8000 : pcm[i] / 0x7fff;
  }
  return float32;
}

/**
 * Calculates the root-mean-square (RMS) amplitude of a Float32 audio buffer.
 *
 * @param samples - Mono audio samples in `[-1, 1]`.
 * @returns RMS amplitude in `[0, 1]`.
 */
export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}
