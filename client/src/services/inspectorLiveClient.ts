/**
 * Gemini 4 Live Inspector Client (`client/src/services/inspectorLiveClient.ts`)
 *
 * Feature:
 *   Browser-side wrapper around `@google/genai` Live API (`ai.live.connect`) using
 *   a server-minted `v1beta` ephemeral auth token.
 *
 * Use cases:
 *   - Stream real-time Push-to-Talk microphone audio (`16 kHz` PCM) with manual VAD signals.
 *   - Receive ALL server content parts (24 kHz audio, input/output transcripts, interruptions).
 *   - Handle Inspector Moreau tool calls (`update_suspicion`, `reveal_evidence`,
 *     `set_current_suspect`, `end_interrogation`) and send structured tool responses.
 *   - Inject bracketed system cues (`[Speaker: NAME]`, `[Analyst note: ...]`).
 */

import {
  FunctionResponseScheduling,
  GoogleGenAI,
  Modality,
  type FunctionCall,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { CONFIG } from '../../../shared/config.js';
import { logCall, logError, logGeminiCall, logInfo } from '../utils/logger.js';

/** Event callbacks emitted by `InspectorLiveClient` to the game controller. */
export interface InspectorLiveHandlers {
  onOpen?: () => void;
  onSetupComplete?: () => void;
  onAudioChunk?: (base64Pcm: string) => void;
  onInputTranscription?: (text: string) => void;
  onOutputTranscription?: (text: string) => void;
  onInterrupted?: () => void;
  onTurnComplete?: () => void;
  onToolCall?: (calls: FunctionCall[]) => void;
  onSessionResumptionUpdate?: (update: { newHandle?: string; resumable?: boolean }) => void;
  onGoAway?: (timeLeft?: string) => void;
  onError?: (error: Error) => void;
  onClose?: (reason: string, code?: number, wasManual?: boolean) => void;
}

/** Options required to connect using a server-minted ephemeral token. */
export interface ConnectLiveOptions {
  token: string;
  model: string;
  /** Optional resumption handle received from a previous `SessionResumptionUpdate`. */
  resumptionHandle?: string;
  handlers: InspectorLiveHandlers;
}

/**
 * Manages the bidirectional WebSocket Live API session for Inspector Deshmukh.
 */
export class InspectorLiveClient {
  private session: Session | null = null;
  private model: string = CONFIG.MODELS.INSPECTOR;
  private manualClose = false;
  private isSetupComplete = false;
  private onSetupCompleteSignal: (() => void) | null = null;

  /**
   * Opens a `v1beta` Gemini Live API WebSocket session using an ephemeral token.
   * All persona, tool, voice, compression, and VAD constraints are locked server-side in the token.
   *
   * @param options - Ephemeral token, model ID, optional resumption handle, and event handlers.
   */
  public async connect(options: ConnectLiveOptions): Promise<void> {
    this.model = options.model;
    this.manualClose = false;
    this.isSetupComplete = false;
    let sawSetupComplete = false;
    let setupCallbackFired = false;

    const fireSetupCompleteIfReady = (): void => {
      if (setupCallbackFired || this.manualClose || !this.session || !sawSetupComplete) {
        return;
      }
      setupCallbackFired = true;
      this.isSetupComplete = true;
      logInfo('Inspector Live API setupComplete ready', { model: this.model });
      options.handlers.onSetupComplete?.();
    };

    this.onSetupCompleteSignal = () => {
      sawSetupComplete = true;
      fireSetupCompleteIfReady();
    };

    logCall('InspectorLiveClient.connect', {
      model: options.model,
      apiVersion: CONFIG.LIVE_API.API_VERSION,
      tokenPresent: Boolean(options.token),
      hasResumptionHandle: Boolean(options.resumptionHandle),
    });

    const ai = new GoogleGenAI({
      apiKey: options.token,
      httpOptions: { apiVersion: CONFIG.LIVE_API.API_VERSION },
    });

    const session = await ai.live.connect({
      model: options.model,
      config: {
        responseModalities: [Modality.AUDIO],
        sessionResumption: options.resumptionHandle
          ? { handle: options.resumptionHandle }
          : {},
      },
      callbacks: {
        onopen: () => {
          logInfo('Inspector Live API WebSocket opened', { model: this.model });
        },
        onmessage: (message: LiveServerMessage) => {
          this.handleServerMessage(message, options.handlers);
        },
        onerror: (event: ErrorEvent) => {
          const err = new Error(event.message || 'Gemini Live API connection error.');
          logError('Inspector Live API error event', err);
          options.handlers.onError?.(err);
        },
        onclose: (event: CloseEvent) => {
          const wasManual = this.manualClose;
          logInfo('Inspector Live API session closed', {
            code: event.code,
            reason: event.reason || 'Session closed',
            wasManual,
          });
          this.session = null;
          this.isSetupComplete = false;
          this.onSetupCompleteSignal = null;
          options.handlers.onClose?.(event.reason || 'Session closed', event.code, wasManual);
        },
      },
    });

    // Assign `this.session` BEFORE invoking `onOpen` / `onSetupComplete` so immediate sends never drop.
    this.session = session;
    if (Boolean((session as unknown as { setupComplete?: unknown }).setupComplete)) {
      sawSetupComplete = true;
    }
    logInfo('Inspector Live API session ready', {
      model: this.model,
      sawSetupComplete,
    });
    options.handlers.onOpen?.();
    fireSetupCompleteIfReady();
  }

  /**
   * Processes every part of an incoming `LiveServerMessage` without skipping
   * simultaneous audio chunks, transcriptions, or tool calls.
   *
   * @param message - Raw Live API server event.
   * @param handlers - Downstream game callbacks.
   */
  private handleServerMessage(
    message: LiveServerMessage,
    handlers: InspectorLiveHandlers
  ): void {
    if (message.setupComplete) {
      this.onSetupCompleteSignal?.();
    }

    const content = message.serverContent;

    if (content?.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        if (part.inlineData?.data) {
          handlers.onAudioChunk?.(part.inlineData.data);
        }
      }
    }

    if (content?.inputTranscription?.text) {
      logGeminiCall({
        scope: 'live.inputTranscription',
        model: this.model,
        output: { charCount: content.inputTranscription.text.length },
      });
      handlers.onInputTranscription?.(content.inputTranscription.text);
    }

    if (content?.outputTranscription?.text) {
      logGeminiCall({
        scope: 'live.outputTranscription',
        model: this.model,
        output: { charCount: content.outputTranscription.text.length },
      });
      handlers.onOutputTranscription?.(content.outputTranscription.text);
    }

    if (content?.interrupted === true) {
      logInfo('Inspector Live API turn interrupted');
      handlers.onInterrupted?.();
    }

    if (content?.turnComplete === true) {
      logInfo('Inspector Live API turnComplete');
      handlers.onTurnComplete?.();
    }

    if (message.toolCall?.functionCalls && message.toolCall.functionCalls.length > 0) {
      logGeminiCall({
        scope: 'live.toolCall',
        model: this.model,
        output: message.toolCall.functionCalls.map((fc) => ({
          id: fc.id,
          name: fc.name,
          argKeys: fc.args ? Object.keys(fc.args) : [],
        })),
      });
      handlers.onToolCall?.(message.toolCall.functionCalls);
    }

    if (message.sessionResumptionUpdate) {
      logInfo('Inspector Live API sessionResumptionUpdate received', {
        resumable: Boolean(message.sessionResumptionUpdate.resumable),
        hasNewHandle: Boolean(message.sessionResumptionUpdate.newHandle),
      });
      handlers.onSessionResumptionUpdate?.({
        newHandle: message.sessionResumptionUpdate.newHandle,
        resumable: message.sessionResumptionUpdate.resumable,
      });
    }

    if (message.goAway) {
      logInfo('Inspector Live API goAway received', {
        timeLeft: message.goAway.timeLeft,
      });
      handlers.onGoAway?.(message.goAway.timeLeft);
    }
  }

  /**
   * Sends a structured user-role context text cue into the Live API session.
   *
   * @param text - Bracketed system cue or opening prompt.
   * @param turnComplete - If true, immediately triggers an Inspector reply.
   */
  public sendContextText(text: string, turnComplete: boolean): void {
    logCall('InspectorLiveClient.sendContextText', {
      charCount: text.length,
      turnComplete,
      isSetupComplete: this.isSetupComplete,
    });
    if (!this.session || !this.isSetupComplete) {
      return;
    }

    logGeminiCall({
      scope: 'live.sendClientContent',
      model: this.model,
      prompt: { charCount: text.length },
      config: { turnComplete },
    });

    this.session.sendClientContent({
      turns: [{ role: 'user', parts: [{ text }] }],
      turnComplete,
    });
  }

  /**
   * Opens manual VAD user activity on Push-to-Talk press so barge-in interrupts
   * ongoing model generation cleanly without leaving an incomplete `clientContent` turn.
   *
   * @param speakerName - Optional name of the suspect holding the button.
   */
  public beginPushToTalk(speakerName?: string): void {
    logCall('InspectorLiveClient.beginPushToTalk', {
      hasSession: Boolean(this.session),
      speakerName,
    });
    if (!this.session) {
      return;
    }

    this.session.sendRealtimeInput({ activityStart: {} });
  }

  /**
   * Streams one base64-encoded 16 kHz mono PCM microphone chunk to Gemini Live API.
   * Raw audio bytes are intentionally excluded from verbose logging.
   *
   * @param base64Pcm - Base64 PCM chunk from `PcmMicCapture`.
   */
  public sendAudioChunk(base64Pcm: string): void {
    if (!this.session) {
      return;
    }
    this.session.sendRealtimeInput({
      audio: {
        data: base64Pcm,
        mimeType: `audio/pcm;rate=${CONFIG.LIVE_API.INPUT_SAMPLE_RATE}`,
      },
    });
  }

  /**
   * Attaches optional silent turn context and signals manual VAD end-of-speech
   * when Push-to-Talk is released.
   *
   * @param turnContextNote - Optional silent context appended inside the user's turn before `activityEnd`.
   */
  public endPushToTalk(turnContextNote?: string): void {
    const cleanNote = turnContextNote?.trim() ?? '';
    logCall('InspectorLiveClient.endPushToTalk', { noteChars: cleanNote.length });
    if (!this.session) {
      return;
    }
    if (cleanNote) {
      logGeminiCall({
        scope: 'live.sendRealtimeText',
        model: this.model,
        prompt: { charCount: cleanNote.length },
      });
      this.session.sendRealtimeInput({ text: cleanNote });
    }
    this.session.sendRealtimeInput({ activityEnd: {} });
  }

  /**
   * Sends the result of a tool call back to the Gemini Live API session.
   *
   * @param id - Tool call identifier from `FunctionCall.id`.
   * @param name - Function name from `FunctionCall.name`.
   * @param response - JSON-serializable result payload.
   */
  public sendToolResponse(
    id: string | undefined,
    name: string | undefined,
    response: Record<string, unknown>
  ): void {
    logCall('InspectorLiveClient.sendToolResponse', { id, name, response });
    if (!this.session || !name) {
      return;
    }

    logGeminiCall({
      scope: 'live.sendToolResponse',
      model: this.model,
      prompt: { id, name, response },
    });

    this.session.sendToolResponse({
      functionResponses: [
        {
          id,
          name,
          response,
          scheduling: FunctionResponseScheduling.SILENT,
        },
      ],
    });
  }

  /**
   * Reports whether the Live API session is currently active.
   *
   * @returns True if connected.
   */
  public isConnected(): boolean {
    return this.session !== null;
  }

  /**
   * Cleanly closes the active Live API WebSocket session.
   */
  public close(): void {
    this.manualClose = true;
    this.isSetupComplete = false;
    this.onSetupCompleteSignal = null;
    logCall('InspectorLiveClient.close', { hadSession: Boolean(this.session) });
    if (this.session) {
      try {
        this.session.close();
      } catch (error) {
        logError('Error closing Inspector Live session', error);
      }
      this.session = null;
    }
  }
}
