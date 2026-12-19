/**
 * Shared Domain Types (`shared/types.ts`)
 *
 * Feature:
 *   Canonical TypeScript interfaces and type aliases shared between the backend
 *   Express API and the frontend React game client.
 *
 * Use cases:
 *   - Enforce strict request/response contracts for `/api/health`, `/api/live/token`,
 *     and `/api/analyst/check`.
 *   - Keep game state serializable for future Firebase online multiplayer sync.
 *   - Provide consistent types for transcripts, contradictions, evidence, and verdicts.
 */

/** Active screen in the game flow. */
export type ScreenId = 'title' | 'briefing' | 'interrogation' | 'verdict';

/** Identifier for either suspect seat on the shared laptop. */
export type SuspectSlot = 'suspect1' | 'suspect2';

/** Valid hard-coded evidence card IDs. */
export type EvidenceId = 'E1' | 'E2' | 'E3';

/** Contradiction severity returned by the Analyst agent. */
export type ContradictionSeverity = 1 | 2 | 3;

/** Connection lifecycle state for the Gemini Live API Inspector session. */
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'closed';

/** Final verdict categories displayed on the Verdict screen. */
export type VerdictOutcome = 'ARRESTED' | 'WALK FREE (BARELY)' | 'WALK FREE';

/** Pair of suspect player names. */
export interface SuspectsPair {
  suspect1: string;
  suspect2: string;
}

/** Single piece of evidence inside the case file. */
export interface EvidenceItem {
  id: EvidenceId;
  label: string;
  text: string;
}

/** Hard-coded or dynamic case file structure. */
export interface CaseFileData {
  id: string;
  title: string;
  location: string;
  timeWindow: string;
  summary: string;
  evidence: readonly EvidenceItem[];
}

/** Kind of entry recorded inside the Inspector's notebook transcript. */
export type TranscriptEntryKind = 'dialogue' | 'contradiction' | 'evidence' | 'system';

/** Single chronological entry in the Inspector's notebook. */
export interface TranscriptEntry {
  id: string;
  kind: TranscriptEntryKind;
  speaker: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
  /** Optional metadata for contradiction or evidence entries. */
  meta?: {
    evidenceId?: EvidenceId;
    earlierQuote?: string;
    newQuote?: string;
    severity?: ContradictionSeverity;
    explanation?: string;
  };
}

/** Structured contradiction record caught by the Analyst agent. */
export interface ContradictionRecord {
  id: string;
  speaker: string;
  earlier_quote: string;
  new_quote: string;
  explanation: string;
  severity: ContradictionSeverity;
  suspicionAdded: number;
  timestamp: number;
}

/** Ephemeral badge/animation event fired when suspicion changes. */
export interface SuspicionDeltaEvent {
  id: string;
  amount: number;
  reason: string;
  timestamp: number;
}

/** Serializable root game state owned by `gameReducer.ts`. */
export interface GameState {
  screen: ScreenId;
  suspects: SuspectsPair;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  round: number;
  currentSuspect: SuspectSlot | null;
  activeSpeaker: SuspectSlot | null;
  isInspectorSpeaking: boolean;
  isInspectorThinking: boolean;
  suspicion: number;
  lastSuspicionEvent: SuspicionDeltaEvent | null;
  transcript: TranscriptEntry[];
  contradictions: ContradictionRecord[];
  contradictionFlashId: string | null;
  revealedEvidence: EvidenceId[];
  activeEvidenceCard: EvidenceId | null;
  hesitationSecondsLeft: number | null;
  isAnalystChecking: boolean;
  isClosingForArrest: boolean;
  isEndingInterrogation: boolean;
  verdict: VerdictOutcome | null;
  verdictReason: string | null;
}

/** Payload sent from client to `POST /api/live/token`. */
export interface LiveTokenRequest {
  suspect1: string;
  suspect2: string;
}

/** Response returned by `POST /api/live/token` (never includes `GEMINI_API_KEY`). */
export interface LiveTokenResponse {
  token: string;
  model: string;
  expiresAt: string;
}

/** Statement entry sent to the Analyst agent for contradiction checking. */
export interface AnalystStatementItem {
  speaker: string;
  text: string;
}

/** Payload sent from client to `POST /api/analyst/check`. */
export interface AnalystCheckRequest {
  suspects: SuspectsPair;
  caseSummary: string;
  revealedEvidence: EvidenceItem[];
  statements: AnalystStatementItem[];
  latestSpeaker: string;
}

/** Strict JSON response contract returned by the Analyst agent. */
export interface AnalystCheckResponse {
  contradiction: boolean;
  speaker: string;
  earlier_quote: string;
  new_quote: string;
  explanation: string;
  severity: ContradictionSeverity;
}

/** Response returned by `GET /api/health`. */
export interface HealthResponse {
  ok: boolean;
  apiKeyConfigured: boolean;
  models: {
    inspector: string;
    analyst: string;
  };
  caseId: string;
  timestamp: string;
}
