/**
 * AudioWorklet PCM Capture Processor (`client/public/pcm-capture-processor.js`)
 *
 * Feature:
 *   Runs on the browser audio rendering thread to capture mono Float32 microphone
 *   audio, downsample it cleanly to 16 kHz 16-bit little-endian PCM, and emit
 *   ~100ms chunks alongside RMS volume metrics.
 *
 * Use cases:
 *   - Feed native `audio/pcm;rate=16000` frames to Gemini 4 Live during Push-to-Talk.
 *   - Drive real-time microphone level indicators without blocking the React UI thread.
 */

class PcmCaptureProcessor extends AudioWorkletProcessor {
  /**
   * Initializes downsampling state targeting 16 kHz mono PCM output frames.
   */
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.targetChunkSamples = 1600; // 100ms at 16 kHz
    this.sampleRatio = sampleRate / this.targetSampleRate;
    this.fractionalIndex = 0;
    this.outputBuffer = new Int16Array(this.targetChunkSamples);
    this.outputOffset = 0;
    this.sumSquares = 0;
    this.rmsSamples = 0;
    this.active = false;

    this.port.onmessage = (event) => {
      if (event.data && typeof event.data.active === 'boolean') {
        this.active = event.data.active;
        if (!this.active) {
          this.flush();
          this.fractionalIndex = 0;
        }
      }
    };
  }

  /**
   * Flushes any partially filled PCM buffer back to the main thread.
   */
  flush() {
    if (this.outputOffset === 0) {
      return;
    }
    const chunk = this.outputBuffer.slice(0, this.outputOffset);
    const rms = this.rmsSamples > 0 ? Math.sqrt(this.sumSquares / this.rmsSamples) : 0;
    this.port.postMessage({ pcmBuffer: chunk.buffer, rms }, [chunk.buffer]);
    this.outputOffset = 0;
    this.sumSquares = 0;
    this.rmsSamples = 0;
  }

  /**
   * Converts incoming audio blocks to 16 kHz Int16 PCM while Push-to-Talk is active.
   *
   * @param inputs - Web Audio API input channels.
   * @returns Always true to keep the processor alive.
   */
  process(inputs) {
    if (!this.active) {
      return true;
    }
    const inputChannel = inputs[0]?.[0];
    if (!inputChannel || inputChannel.length === 0) {
      return true;
    }

    let pos = this.fractionalIndex;
    while (pos < inputChannel.length) {
      const idx = Math.floor(pos);
      const nextIdx = Math.min(idx + 1, inputChannel.length - 1);
      const frac = pos - idx;
      const sample = inputChannel[idx] * (1 - frac) + inputChannel[nextIdx] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));

      this.outputBuffer[this.outputOffset++] =
        clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      this.sumSquares += clamped * clamped;
      this.rmsSamples += 1;

      if (this.outputOffset >= this.targetChunkSamples) {
        this.flush();
      }
      pos += this.sampleRatio;
    }
    this.fractionalIndex = pos - inputChannel.length;

    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
