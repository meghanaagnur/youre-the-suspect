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

/** Valid hard-coded evidence card IDs (E1–E5). */
export type EvidenceId = 'E1' | 'E2' | 'E3' | 'E4' | 'E5';

/** Contradiction severity returned by the Analyst agent. */
export type ContradictionSeverity = 1 | 2 | 3;

/** Category of finding emitted by the map-aware Analyst agent. */
export type AnalystFlagType =
  | 'contradiction'
  | 'travel_time'
  | 'weak_travel_followup'
  | 'vouching'
  | 'evasive'
  | 'consistent'
  | 'none';

/** Interrogation escalation tier identifiers driven by suspicion (0–100). */
export type EscalationTierId = 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'arrest';

/** Binary accusation outcome decided by game rules (`suspicion >= 70`). */
export type ClosingOutcome = 'ARRESTED' | 'WALK FREE';

/** Connection lifecycle state for the Gemini Live API Inspector session. */
export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'reconnecting'
  | 'connected'
  | 'error'
  | 'closed';

/** Canonical machine-readable reason why an interrogation ended (logged cleanly with zero transcript text). */
export type InterrogationEndReason =
  | 'round_5_complete'
  | 'suspicion_100'
  | 'end_early'
  | 'connection_lost_user_ended'
  | 'test_jump_booking'
  | 'test_jump_walk_free';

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
export type TranscriptEntryKind = 'dialogue' | 'contradiction' | 'evidence' | 'system' | 'followup';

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
  /** Number of spoken answers submitted by the player (`0–5`). */
  roundsAnswered: number;
  currentSuspect: SuspectSlot | null;
  activeSpeaker: SuspectSlot | null;
  isInspectorSpeaking: boolean;
  isInspectorThinking: boolean;
  suspicion: number;
  lastSuspicionEvent: SuspicionDeltaEvent | null;
  /** Persistent record of the most recent suspicion change (shown in `?test=1` debug panel). */
  lastRecordedSuspicionEvent: SuspicionDeltaEvent | null;
  transcript: TranscriptEntry[];
  contradictions: ContradictionRecord[];
  contradictionFlashId: string | null;
  revealedEvidence: EvidenceId[];
  activeEvidenceCard: EvidenceId | null;
  hesitationSecondsLeft: number | null;
  isAnalystChecking: boolean;
  isFinalFollowUp: boolean;
  isClosingForArrest: boolean;
  isEndingInterrogation: boolean;
  /** True while Inspector Moreau delivers his closing line (stands, slides cuffs, lamp flickers once). */
  closingDramaActive: boolean;
  /** Closing line shown as a subtitle when audio is unavailable or times out. */
  closingSubtitle: string | null;
  /** True during the fade-to-black transition into the ending screen. */
  isFadingToVerdict: boolean;
  closingLine: string | null;
  verdict: VerdictOutcome | null;
  verdictReason: string | null;
}

/** Payload sent from client to `POST /api/live/token`. */
export interface LiveTokenRequest {
  suspect1: string;
  suspect2: string;
  /** Optional Gemini Live session resumption handle from `SessionResumptionUpdate`. */
  resumptionHandle?: string;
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
  /** True when the latest answer is responding to a map travel-time follow-up question. */
  pendingTravelFollowUp?: boolean;
}

/** Strict JSON response contract returned by the Analyst agent. */
export interface AnalystCheckResponse {
  contradiction: boolean;
  type: AnalystFlagType;
  speaker: string;
  earlier_quote: string;
  new_quote: string;
  explanation: string;
  severity: ContradictionSeverity;
}

/** Payload sent from client to `POST /api/closing/final-question`. */
export interface FinalFollowUpRequest {
  suspects: SuspectsPair;
  caseSummary: string;
  revealedEvidence: EvidenceItem[];
  statements: AnalystStatementItem[];
}

/** Strict JSON response returned by `POST /api/closing/final-question`. */
export interface FinalFollowUpResponse {
  question: string;
  weakPoint: string;
}

/** Compact contradiction summary passed into `POST /api/closing/verdict-line`. */
export interface ClosingContradictionSummary {
  earlier_quote: string;
  new_quote: string;
  explanation: string;
  severity: ContradictionSeverity;
}

/** Payload sent from client to `POST /api/closing/verdict-line`. */
export interface ClosingLineRequest {
  outcome: ClosingOutcome;
  suspicion: number;
  suspects: SuspectsPair;
  statements: AnalystStatementItem[];
  contradictions: ClosingContradictionSummary[];
}

/** Strict JSON response returned by `POST /api/closing/verdict-line`. */
export interface ClosingLineResponse {
  outcome: ClosingOutcome;
  line: string;
  citedContradiction: string;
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

/** Supported character-render image MIME types accepted by `/api/mugshot/generate`. */
export type MugshotInputMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

/** Payload sent from client to `POST /api/mugshot/generate` (memory-only, never saved). */
export interface MugshotGenerateRequest {
  imageBase64: string;
  mimeType: MugshotInputMimeType;
}

/** Response returned by `POST /api/mugshot/generate` (memory-only, never saved). */
export interface MugshotGenerateResponse {
  portraitBase64: string;
  mimeType: string;
}

/** Structured alibi details for one suspect extracted live from the bench conversation. */
export interface AlibiPersonSummary {
  place: string;
  times: string;
  witnesses: string;
}

/** Live structured "Agreed Story" object extracted by Gemini 4 Neon every ~10 seconds. */
export interface AgreedStoryData {
  player_alibi: AlibiPersonSummary;
  leo_alibi: AlibiPersonSummary;
  open_points: string[];
}

/** Payload sent from client to `POST /api/live/leo-token`. */
export interface LeoLiveTokenRequest {
  playerName: string;
}

/** Payload sent from client to `POST /api/alibi/extract`. */
export interface AlibiExtractRequest {
  playerName: string;
  transcript: AnalystStatementItem[];
}

/** Single generated dialogue line in Leo's dynamic interrogation script. */
export interface GeneratedInterrogationLine {
  speaker: 'INSPECTOR' | 'LEO';
  text: string;
}

/** Structured dynamic Leo interrogation script returned by `POST /api/alibi/generate-script`. */
export interface GeneratedLeoScript {
  /** Alternating Inspector/Leo lines where Leo sticks to his agreed alibi (6–7 lines). */
  preKeyLines: GeneratedInterrogationLine[];
  /** Key moment where Inspector Moreau asks Leo where the player was around 21:40 (knock window). */
  keyQuestion: string;
  /** Variant when player does NOT knock: Leo vouches for the player (+10 suspicion). */
  noKnockLines: GeneratedInterrogationLine[];
  /** Variant when player knocks on the glass: Leo stays disciplined and refuses to vouch. */
  knockLines: GeneratedInterrogationLine[];
}

/** Payload sent from client to `POST /api/alibi/generate-script`. */
export interface GenerateLeoScriptRequest {
  playerName: string;
  agreedStory: AgreedStoryData;
}

/** Speaker identifier for server-side eavesdrop TTS generation. */
export type TtsSpeaker = 'INSPECTOR' | 'LEO';

/** Payload sent from client to `POST /api/tts/line`. */
export interface TtsLineRequest {
  speaker: TtsSpeaker;
  text: string;
}

/** Response returned by `POST /api/tts/line` (base64 WAV audio, never logged). */
export interface TtsLineResponse {
  audioBase64: string;
  mimeType: string;
}
