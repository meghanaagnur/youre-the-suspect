/**
 * Pure Game State Reducer (`client/src/state/gameReducer.ts`)
 *
 * Feature:
 *   Deterministic state container for "You're the Suspect", handling screen
 *   transitions, suspicion math, live transcript updates, evidence reveals,
 *   contradiction records, and final verdicts.
 *
 * Use cases:
 *   - Drive the local shared-laptop game cleanly with predictable state updates.
 *   - Stay 100% serializable so a future Firebase multiplayer layer can sync
 *     actions or state snapshots directly across devices.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  ConnectionStatus,
  ContradictionRecord,
  EvidenceId,
  GameState,
  ScreenId,
  SuspectSlot,
  SuspectsPair,
  TranscriptEntry,
  VerdictOutcome,
} from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

/** Discriminated union of all game actions. */
export type GameAction =
  | { type: 'SET_SCREEN'; screen: ScreenId }
  | { type: 'SET_SUSPECTS'; suspects: SuspectsPair }
  | { type: 'SET_CONNECTION_STATUS'; status: ConnectionStatus; error?: string | null }
  | { type: 'SET_ROUND'; round: number }
  | { type: 'INCREMENT_ROUNDS_ANSWERED' }
  | { type: 'SET_CURRENT_SUSPECT'; slot: SuspectSlot | null }
  | { type: 'SET_ACTIVE_SPEAKER'; slot: SuspectSlot | null }
  | { type: 'SET_INSPECTOR_SPEAKING'; speaking: boolean }
  | { type: 'SET_INSPECTOR_THINKING'; thinking: boolean }
  | { type: 'ADD_SUSPICION'; amount: number; reason: string }
  | { type: 'SET_SUSPICION'; value: number; reason: string }
  | { type: 'CLEAR_SUSPICION_EVENT' }
  | { type: 'APPEND_TRANSCRIPT_DELTA'; speaker: string; text: string; kind?: TranscriptEntry['kind'] }
  | { type: 'FINALIZE_TRANSCRIPT_TURN'; speaker?: string }
  | { type: 'ADD_NOTEBOOK_ENTRY'; entry: Omit<TranscriptEntry, 'id' | 'timestamp'> }
  | { type: 'ADD_CONTRADICTION'; record: Omit<ContradictionRecord, 'id' | 'timestamp'> }
  | { type: 'CLEAR_CONTRADICTION_FLASH' }
  | { type: 'REVEAL_EVIDENCE'; evidenceId: EvidenceId }
  | { type: 'DISMISS_EVIDENCE_CARD' }
  | { type: 'SET_HESITATION_SECONDS'; seconds: number | null }
  | { type: 'SET_ANALYST_CHECKING'; checking: boolean }
  | { type: 'SET_FINAL_FOLLOWUP'; active: boolean }
  | { type: 'BEGIN_ARREST_SEQUENCE' }
  | { type: 'BEGIN_END_SEQUENCE' }
  | { type: 'SET_CLOSING_SUBTITLE'; text: string | null }
  | { type: 'SET_FADING_TO_VERDICT'; fading: boolean }
  | { type: 'FINISH_VERDICT'; reason?: string; closingLine?: string }
  | { type: 'RESET_GAME'; keepNames?: boolean };

/**
 * Computes the final verdict string from the shared suspicion score.
 * Checkpoint 3B rule: suspicion >= 70 accuses/arrests the player; below 70 walks free.
 *
 * @param suspicion - Final clamped suspicion score (`0–100`).
 * @returns `'ARRESTED'` or `'WALK FREE'`.
 */
export function computeVerdict(suspicion: number): VerdictOutcome {
  logCall('gameReducer.computeVerdict', { suspicion });
  if (suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD) {
    return 'ARRESTED';
  }
  return 'WALK FREE';
}

/** Normalizes notebook text for consecutive duplicate detection. */
function normalizeNotebookText(text: string): string {
  return text.replace(/\*+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Generates a lightweight unique ID for notebook entries, events, and contradictions.
 *
 * @param prefix - Short category prefix (e.g., `'tx'`, `'ct'`, `'ev'`).
 * @returns Unique string identifier.
 */
function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Creates a fresh initial `GameState` for starting a new interrogation.
 *
 * @param suspects - Optional pre-filled suspect names.
 * @returns Clean `GameState` starting on the Title screen.
 */
export function createInitialGameState(suspects?: SuspectsPair): GameState {
  logCall('gameReducer.createInitialGameState', { suspects });
  return {
    screen: 'title',
    suspects: suspects ?? {
      suspect1: CONFIG.DEFAULTS.SUSPECT_1_PLACEHOLDER,
      suspect2: CONFIG.DEFAULTS.SUSPECT_2_PLACEHOLDER,
    },
    connectionStatus: 'idle',
    connectionError: null,
    round: 1,
    roundsAnswered: 0,
    currentSuspect: 'suspect1',
    activeSpeaker: null,
    isInspectorSpeaking: false,
    isInspectorThinking: false,
    suspicion: CONFIG.GAME_RULES.INITIAL_SUSPICION,
    lastSuspicionEvent: null,
    lastRecordedSuspicionEvent: null,
    transcript: [],
    contradictions: [],
    contradictionFlashId: null,
    revealedEvidence: [],
    activeEvidenceCard: null,
    hesitationSecondsLeft: null,
    isAnalystChecking: false,
    isFinalFollowUp: false,
    isClosingForArrest: false,
    isEndingInterrogation: false,
    closingDramaActive: false,
    closingSubtitle: null,
    isFadingToVerdict: false,
    closingLine: null,
    verdict: null,
    verdictReason: null,
  };
}

/**
 * Pure reducer applying game actions to produce the next immutable `GameState`.
 *
 * @param state - Current `GameState`.
 * @param action - Dispatched `GameAction`.
 * @returns Updated `GameState`.
 */
export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type !== 'SET_HESITATION_SECONDS') {
    logCall('gameReducer', { type: action.type });
  }

  switch (action.type) {
    case 'SET_SCREEN':
      return { ...state, screen: action.screen };

    case 'SET_SUSPECTS':
      return { ...state, suspects: action.suspects };

    case 'SET_CONNECTION_STATUS':
      return {
        ...state,
        connectionStatus: action.status,
        connectionError: action.error !== undefined ? action.error : state.connectionError,
      };

    case 'SET_ROUND':
      return {
        ...state,
        round: Math.min(CONFIG.GAME_RULES.TOTAL_ROUNDS, Math.max(1, action.round)),
      };

    case 'INCREMENT_ROUNDS_ANSWERED':
      return {
        ...state,
        roundsAnswered: Math.min(CONFIG.GAME_RULES.TOTAL_ROUNDS, state.roundsAnswered + 1),
      };

    case 'SET_CURRENT_SUSPECT':
      return { ...state, currentSuspect: action.slot };

    case 'SET_ACTIVE_SPEAKER':
      return { ...state, activeSpeaker: action.slot };

    case 'SET_INSPECTOR_SPEAKING':
      return { ...state, isInspectorSpeaking: action.speaking };

    case 'SET_INSPECTOR_THINKING':
      return { ...state, isInspectorThinking: action.thinking };

    case 'ADD_SUSPICION': {
      const roundedAmount = Math.round(action.amount);
      const nextSuspicion = Math.max(
        0,
        Math.min(CONFIG.GAME_RULES.MAX_SUSPICION, state.suspicion + roundedAmount)
      );
      const event = {
        id: makeId('sp'),
        amount: roundedAmount,
        reason: action.reason,
        timestamp: Date.now(),
      };
      return {
        ...state,
        suspicion: nextSuspicion,
        lastSuspicionEvent: event,
        lastRecordedSuspicionEvent: event,
      };
    }

    case 'SET_SUSPICION': {
      const nextSuspicion = Math.max(
        0,
        Math.min(CONFIG.GAME_RULES.MAX_SUSPICION, Math.round(action.value))
      );
      const delta = nextSuspicion - state.suspicion;
      const event = {
        id: makeId('sp'),
        amount: delta,
        reason: action.reason,
        timestamp: Date.now(),
      };
      return {
        ...state,
        suspicion: nextSuspicion,
        lastSuspicionEvent: event,
        lastRecordedSuspicionEvent: event,
      };
    }

    case 'CLEAR_SUSPICION_EVENT':
      return { ...state, lastSuspicionEvent: null };

    case 'APPEND_TRANSCRIPT_DELTA': {
      const last = state.transcript[state.transcript.length - 1];
      const kind = action.kind ?? 'dialogue';
      const chunk = action.text;
      if (last && !last.isFinal && last.kind === kind && last.speaker === action.speaker) {
        const normChunk = normalizeNotebookText(chunk);
        if (normChunk.length >= 12 && normalizeNotebookText(last.text).endsWith(normChunk)) {
          return state;
        }
        const needsSpace =
          last.text.length > 0 &&
          chunk.length > 0 &&
          !/\s$/.test(last.text) &&
          !/^[\s.,!?;:'"’)\]]/.test(chunk);
        const updated: TranscriptEntry = {
          ...last,
          text: `${last.text}${needsSpace ? ' ' : ''}${chunk}`,
        };
        return {
          ...state,
          transcript: [...state.transcript.slice(0, -1), updated],
        };
      }

      const entry: TranscriptEntry = {
        id: makeId('tx'),
        kind,
        speaker: action.speaker,
        text: chunk.trimStart(),
        timestamp: Date.now(),
        isFinal: false,
      };
      return { ...state, transcript: [...state.transcript, entry] };
    }

    case 'FINALIZE_TRANSCRIPT_TURN': {
      let changed = false;
      const transcript = state.transcript.map((entry, idx) => {
        const matches = !action.speaker || entry.speaker === action.speaker;
        const isLast = idx === state.transcript.length - 1;
        if (!entry.isFinal && matches && isLast) {
          changed = true;
          return { ...entry, isFinal: true, text: entry.text.trim() };
        }
        return entry;
      });
      if (!changed) {
        return state;
      }
      // Drop final entry if empty or identical to the immediately preceding entry from the same speaker.
      const len = transcript.length;
      if (len >= 1) {
        const last = transcript[len - 1];
        const normLast = normalizeNotebookText(last.text);
        if (!normLast) {
          return { ...state, transcript: transcript.slice(0, -1) };
        }
        if (len >= 2) {
          const prev = transcript[len - 2];
          if (
            prev.speaker.toUpperCase() === last.speaker.toUpperCase() &&
            normalizeNotebookText(prev.text) === normLast
          ) {
            return { ...state, transcript: transcript.slice(0, -1) };
          }
        }
      }
      return { ...state, transcript };
    }

    case 'ADD_NOTEBOOK_ENTRY': {
      const last = state.transcript[state.transcript.length - 1];
      if (
        last &&
        last.speaker.toUpperCase() === action.entry.speaker.toUpperCase() &&
        normalizeNotebookText(last.text) === normalizeNotebookText(action.entry.text)
      ) {
        return state;
      }
      const entry: TranscriptEntry = {
        ...action.entry,
        id: makeId('nb'),
        timestamp: Date.now(),
      };
      return { ...state, transcript: [...state.transcript, entry] };
    }

    case 'ADD_CONTRADICTION': {
      const record: ContradictionRecord = {
        ...action.record,
        id: makeId('ct'),
        timestamp: Date.now(),
      };
      const notebookEntry: TranscriptEntry = {
        id: makeId('nbct'),
        kind: 'contradiction',
        speaker: 'CONTRADICTION',
        text: `${record.earlier_quote} vs ${record.new_quote}`,
        timestamp: record.timestamp,
        isFinal: true,
        meta: {
          earlierQuote: record.earlier_quote,
          newQuote: record.new_quote,
          severity: record.severity,
          explanation: record.explanation,
        },
      };
      return {
        ...state,
        contradictions: [...state.contradictions, record],
        contradictionFlashId: record.id,
        transcript: [...state.transcript, notebookEntry],
      };
    }

    case 'CLEAR_CONTRADICTION_FLASH':
      return { ...state, contradictionFlashId: null };

    case 'REVEAL_EVIDENCE': {
      const alreadyRevealed = state.revealedEvidence.includes(action.evidenceId);
      const evidenceItem = CONFIG.CASE_FILE.evidence.find((e) => e.id === action.evidenceId);
      const revealedEvidence = alreadyRevealed
        ? state.revealedEvidence
        : [...state.revealedEvidence, action.evidenceId];
      const transcript = alreadyRevealed || !evidenceItem
        ? state.transcript
        : [
            ...state.transcript,
            {
              id: makeId('ev'),
              kind: 'evidence' as const,
              speaker: `EVIDENCE ${evidenceItem.id}`,
              text: evidenceItem.text.replace('Suspect 1', state.suspects.suspect1),
              timestamp: Date.now(),
              isFinal: true,
              meta: { evidenceId: evidenceItem.id },
            },
          ];
      return {
        ...state,
        revealedEvidence,
        activeEvidenceCard: action.evidenceId,
        transcript,
      };
    }

    case 'DISMISS_EVIDENCE_CARD':
      return { ...state, activeEvidenceCard: null };

    case 'SET_HESITATION_SECONDS':
      return { ...state, hesitationSecondsLeft: action.seconds };

    case 'SET_ANALYST_CHECKING':
      return { ...state, isAnalystChecking: action.checking };

    case 'SET_FINAL_FOLLOWUP':
      return { ...state, isFinalFollowUp: action.active };

    case 'BEGIN_ARREST_SEQUENCE':
      return {
        ...state,
        isClosingForArrest: true,
        closingDramaActive: true,
        isFinalFollowUp: false,
        activeSpeaker: null,
        hesitationSecondsLeft: null,
      };

    case 'BEGIN_END_SEQUENCE':
      return {
        ...state,
        isEndingInterrogation: true,
        closingDramaActive: true,
        isFinalFollowUp: false,
        activeSpeaker: null,
        hesitationSecondsLeft: null,
      };

    case 'SET_CLOSING_SUBTITLE':
      return { ...state, closingSubtitle: action.text };

    case 'SET_FADING_TO_VERDICT':
      return { ...state, isFadingToVerdict: action.fading };

    case 'FINISH_VERDICT':
      return {
        ...state,
        screen: 'verdict',
        connectionStatus: 'closed',
        isInspectorSpeaking: false,
        isInspectorThinking: false,
        isFinalFollowUp: false,
        closingDramaActive: false,
        closingSubtitle: null,
        isFadingToVerdict: false,
        activeSpeaker: null,
        hesitationSecondsLeft: null,
        closingLine: action.closingLine ?? state.closingLine,
        verdict: computeVerdict(state.suspicion),
        verdictReason:
          action.reason ??
          (state.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD
            ? `Final suspicion reached ${state.suspicion}/100 — ARRESTED.`
            : `Final suspicion stayed at ${state.suspicion}/100 — WALK FREE.`),
      };

    case 'RESET_GAME':
      return createInitialGameState(action.keepNames ? state.suspects : undefined);

    default:
      return state;
  }
}
