/**
 * Interrogation Orchestration Hook (`client/src/hooks/useInterrogationController.ts`)
 *
 * Feature:
 *   Connects the Gemini 4 Live Inspector client, Push-to-Talk microphone capture,
 *   24 kHz gapless audio playback, server-side Gemini 4 Neon Analyst checks,
 *   hesitation timer, interruption penalties, tool execution, and verdict flow.
 *
 * Use cases:
 *   - Keep all real-time voice interrogation business logic out of presentational components.
 *   - Enforce the 5-round structure, hesitation/interruption rules, and suspicion-100 arrest.
 */

import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject } from 'react';
import type { FunctionCall } from '@google/genai';
import { CONFIG } from '../../../shared/config.js';
import { getEscalationTier } from '../../../shared/escalation.js';
import {
  doesClosingLineMatchVerdict,
  resolveConsistentClosingLine,
} from '../../../shared/verdictLine.js';
import type {
  AnalystStatementItem,
  ClosingOutcome,
  EscalationTierId,
  EvidenceId,
  GameState,
  InterrogationEndReason,
  SuspectSlot,
} from '../../../shared/types.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import { PcmMicCapture } from '../audio/pcmCapture.js';
import { PcmAudioPlayer } from '../audio/pcmPlayback.js';
import { resumeSharedAudioContext } from '../audio/sharedAudioContext.js';
import {
  requestAnalystCheck,
  requestClosingLine,
  requestFinalFollowUp,
  requestLiveToken,
} from '../services/backendApi.js';
import { InspectorLiveClient } from '../services/inspectorLiveClient.js';
import { computeVerdict, type GameAction } from '../state/gameReducer.js';
import { logCall, logError, logInfo } from '../utils/logger.js';

/** Values exposed by `useInterrogationController` to the Interrogation screen. */
export interface InterrogationController {
  inspectorAudioLevel: number;
  micAudioLevel: number;
  reconnectAttempt: number;
  maxReconnectAttempts: number;
  connectionLostExhausted: boolean;
  startTalking: (slot: SuspectSlot) => void;
  stopTalking: (slot: SuspectSlot) => void;
  retryConnection: () => void;
  endAfterConnectionLost: () => void;
  dismissEvidenceCard: () => void;
  triggerEmergencyExit: () => void;
  jumpSuspicionForTest: (value: number) => void;
  skipToFinalQuestionForTest: () => void;
  jumpToBookingForTest: () => void;
  jumpToWalkFreeForTest: () => void;
  cycleEvidenceForTest: () => void;
  revealEvidenceForTest: (evidenceId: EvidenceId) => void;
}

/**
 * Resolves a suspect name string (from Gemini tool calls) into `'suspect1'` or `'suspect2'`.
 *
 * @param name - Name supplied by Inspector Deshmukh.
 * @param suspects - Current pair of suspect names.
 * @returns Matching `SuspectSlot` or `null` if unmatched.
 */
function resolveSuspectSlot(
  name: string,
  suspects: GameState['suspects']
): SuspectSlot | null {
  const normalized = name.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized === suspects.suspect1.trim().toLowerCase() || normalized.includes('1')) {
    return 'suspect1';
  }
  if (normalized === suspects.suspect2.trim().toLowerCase() || normalized.includes('2')) {
    return 'suspect2';
  }
  if (suspects.suspect1.toLowerCase().includes(normalized)) {
    return 'suspect1';
  }
  if (suspects.suspect2.toLowerCase().includes(normalized)) {
    return 'suspect2';
  }
  return null;
}

/**
 * Orchestrates the active interrogation room lifecycle while `state.screen === 'interrogation'`.
 *
 * @param state - Current `GameState`.
 * @param dispatch - Reducer dispatch function.
 * @returns Audio levels and imperative control handlers for the UI.
 */
export function useInterrogationController(
  state: GameState,
  dispatch: Dispatch<GameAction>,
  priorStatements: AnalystStatementItem[] = [],
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>
): InterrogationController {
  const [inspectorAudioLevel, setInspectorAudioLevel] = useState(0);
  const [micAudioLevel, setMicAudioLevel] = useState(0);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [connectionLostExhausted, setConnectionLostExhausted] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const priorStatementsRef = useRef<AnalystStatementItem[]>(priorStatements);
  priorStatementsRef.current = priorStatements;

  const audioBridgeRef = useRef(inspectorAudioRef);
  audioBridgeRef.current = inspectorAudioRef;

  const liveClientRef = useRef<InspectorLiveClient | null>(null);
  const micRef = useRef<PcmMicCapture | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);

  const turnCompletePendingRef = useRef(false);
  const pendingVerdictAfterAudioRef = useRef<string | null>(null);
  const pendingClosingLineRef = useRef<string | null>(null);
  const pendingSilentNotesRef = useRef<string[]>([]);
  const hesitationIntervalRef = useRef<number | null>(null);
  const hesitationDeadlineRef = useRef<number | null>(null);
  const pausedHesitationMsRef = useRef<number | null>(null);
  const hesitationPenalizedRoundKeyRef = useRef<string | null>(null);
  const hasAnsweredCurrentQuestionRef = useRef(false);
  const pttStartedAtRef = useRef(0);
  const answerSeqRef = useRef(0);
  const finalFollowUpAskedSeqRef = useRef<number | null>(null);
  const prefetchedFinalFollowUpRef = useRef<{ question: string; weakPoint: string } | null>(null);
  const suppressIntermediateModelAudioRef = useRef(false);
  const lastAnalyzedSignatureRef = useRef('');
  const inInputSystemCueRef = useRef(false);
  const openingAudioNudgedRef = useRef(false);
  const awaitOpeningAudioRef = useRef(false);
  const analystDebounceRef = useRef<number | null>(null);
  const activeAnalystPromiseRef = useRef<Promise<void> | null>(null);
  const pendingAnalystSlotRef = useRef<SuspectSlot | null>(null);
  const runAnalystCheckRef = useRef<((slot: SuspectSlot) => Promise<void>) | null>(null);
  const suspicionEventTimerRef = useRef<number | null>(null);
  const contradictionFlashTimerRef = useRef<number | null>(null);
  const evidenceToastTimerRef = useRef<number | null>(null);
  const fallbackVerdictTimerRef = useRef<number | null>(null);
  const postAudioTimerRef = useRef<number | null>(null);
  const subtitleFallbackTimerRef = useRef<number | null>(null);
  const fadeOutTimerRef = useRef<number | null>(null);
  const closingAudioReceivedRef = useRef(false);
  const closingTransitionStartedRef = useRef(false);
  const lastSpeakerRef = useRef<SuspectSlot>('suspect1');
  const suspectAnswersCountRef = useRef(0);
  const inspectorSpokeThisTurnRef = useRef(false);
  const finalFollowUpPhaseRef = useRef<'idle' | 'generating' | 'awaiting_answer' | 'completed'>('idle');
  const concludingRef = useRef(false);
  const pendingTravelFollowUpRef = useRef(false);
  const lastEscalationTierIdRef = useRef<EscalationTierId>(getEscalationTier(state.suspicion).id);
  const endReasonLoggedRef = useRef(false);
  const resumptionHandleRef = useRef<string | null>(null);
  const hasOpenedOnceRef = useRef(false);
  const reconnectFailuresRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const pendingGoAwayReconnectRef = useRef(false);
  const socketEpochRef = useRef(0);
  const handledFailureEpochRef = useRef(-1);
  const micWarningRef = useRef<string | null>(null);
  const openLiveConnectionRef = useRef<
    ((opts: { isReconnect: boolean; forceFreshWithoutHandle?: boolean }) => Promise<void>) | null
  >(null);

  /** Clears any scheduled automatic Live reconnection timer. */
  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  /**
   * Emits a single clean console line explaining why the interrogation ended.
   * Strictly omits transcript text, quotes, API keys, tokens, and resumption handles.
   */
  const logInterrogationEndReason = useCallback(
    (endReason: InterrogationEndReason, outcome: ClosingOutcome) => {
      if (endReasonLoggedRef.current) return;
      endReasonLoggedRef.current = true;
      const snap = stateRef.current;
      console.info(
        `[INTERROGATION_ENDED] suspicion=${snap.suspicion}/100 verdict=${outcome} reason=${endReason} round=${snap.round}/${CONFIG.GAME_RULES.TOTAL_ROUNDS} roundsAnswered=${snap.roundsAnswered} contradictions=${snap.contradictions.length}`
      );
    },
    []
  );

  /** Clears the active hesitation countdown timer (and optionally any paused remainder). */
  const clearHesitationTimer = useCallback(
    (clearPaused = true) => {
      if (hesitationIntervalRef.current !== null) {
        window.clearInterval(hesitationIntervalRef.current);
        hesitationIntervalRef.current = null;
      }
      hesitationDeadlineRef.current = null;
      if (clearPaused) {
        pausedHesitationMsRef.current = null;
      }
      dispatch({ type: 'SET_HESITATION_SECONDS', seconds: null });
    },
    [dispatch]
  );

  /** Pauses the active hesitation countdown while reconnecting without applying any penalty. */
  const pauseHesitationTimer = useCallback(() => {
    if (hesitationDeadlineRef.current !== null) {
      pausedHesitationMsRef.current = Math.max(
        1000,
        hesitationDeadlineRef.current - Date.now()
      );
    }
    clearHesitationTimer(false);
  }, [clearHesitationTimer]);

  /** Collects the full statement log including Rohan's prior Room 01 statements. */
  const collectAllStatements = useCallback((): AnalystStatementItem[] => {
    const snapshot = stateRef.current;
    const liveStatements = snapshot.transcript
      .filter((entry) => entry.kind === 'dialogue' && entry.text.trim().length > 0)
      .map((entry) => ({ speaker: entry.speaker, text: entry.text.trim() }));
    return [...priorStatementsRef.current, ...liveStatements];
  }, []);

  /** Collects revealed evidence items with Suspect 1 placeholder substituted. */
  const collectRevealedEvidence = useCallback(() => {
    const snapshot = stateRef.current;
    return CONFIG.CASE_FILE.evidence
      .filter((item) => snapshot.revealedEvidence.includes(item.id))
      .map((item) => ({
        ...item,
        text: item.text.replace('Suspect 1', snapshot.suspects.suspect1),
      }));
  }, []);

  /** Clears all pending closing sequence timers cleanly. */
  const clearClosingTimers = useCallback(() => {
    if (fallbackVerdictTimerRef.current !== null) {
      window.clearTimeout(fallbackVerdictTimerRef.current);
      fallbackVerdictTimerRef.current = null;
    }
    if (postAudioTimerRef.current !== null) {
      window.clearTimeout(postAudioTimerRef.current);
      postAudioTimerRef.current = null;
    }
    if (subtitleFallbackTimerRef.current !== null) {
      window.clearTimeout(subtitleFallbackTimerRef.current);
      subtitleFallbackTimerRef.current = null;
    }
    if (fadeOutTimerRef.current !== null) {
      window.clearTimeout(fadeOutTimerRef.current);
      fadeOutTimerRef.current = null;
    }
  }, []);

  /** Finalizes the current game and transitions cleanly to the Ending experience. */
  const finalizeVerdict = useCallback(
    (reason: string, closingLine?: string) => {
      const outcome: ClosingOutcome =
        computeVerdict(stateRef.current.suspicion) === 'ARRESTED' ? 'ARRESTED' : 'WALK FREE';
      const fallback =
        outcome === 'ARRESTED'
          ? CONFIG.ENDINGS.FALLBACK_ARREST_LINE
          : CONFIG.ENDINGS.FALLBACK_RELEASE_LINE;
      const resolvedLine = resolveConsistentClosingLine(
        outcome,
        closingLine ?? pendingClosingLineRef.current,
        fallback
      );
      logCall('useInterrogationController.finalizeVerdict', {
        reason,
        outcome,
        hasClosingLine: Boolean(resolvedLine),
      });
      clearHesitationTimer();
      clearClosingTimers();
      pendingVerdictAfterAudioRef.current = null;
      pendingClosingLineRef.current = null;
      closingAudioReceivedRef.current = false;
      closingTransitionStartedRef.current = false;
      micRef.current?.stopTransmitting();
      liveClientRef.current?.close();
      dispatch({ type: 'FINISH_VERDICT', reason, closingLine: resolvedLine });
    },
    [clearClosingTimers, clearHesitationTimer, dispatch]
  );

  /** Fades the interrogation room to black over 650 ms before entering the verdict/booking flow. */
  const runFadeToVerdict = useCallback(
    (reason: string, closingLine?: string) => {
      if (closingTransitionStartedRef.current || stateRef.current.screen !== 'interrogation') {
        return;
      }
      closingTransitionStartedRef.current = true;
      clearClosingTimers();
      const resolvedLine = closingLine ?? pendingClosingLineRef.current ?? undefined;
      dispatch({ type: 'SET_FADING_TO_VERDICT', fading: true });
      fadeOutTimerRef.current = window.setTimeout(() => {
        finalizeVerdict(reason, resolvedLine);
      }, CONFIG.GAME_RULES.CLOSING_FADE_TO_BLACK_MS);
    },
    [clearClosingTimers, dispatch, finalizeVerdict]
  );

  /** Shows the closing line as a bottom-center subtitle for 4 s when audio fails or times out, then fades out. */
  const runClosingSubtitleFallback = useCallback(
    (reason: string, closingLine: string) => {
      if (closingTransitionStartedRef.current || stateRef.current.screen !== 'interrogation') {
        return;
      }
      clearClosingTimers();
      pendingClosingLineRef.current = closingLine;
      dispatch({ type: 'SET_CLOSING_SUBTITLE', text: closingLine });
      subtitleFallbackTimerRef.current = window.setTimeout(() => {
        runFadeToVerdict(reason, closingLine);
      }, CONFIG.GAME_RULES.CLOSING_SUBTITLE_FALLBACK_MS);
    },
    [clearClosingTimers, dispatch, runFadeToVerdict]
  );

  /** Builds an immediate in-character fallback line referencing the strongest contradiction if available. */
  const buildImmediateClosingFallback = useCallback((outcome: ClosingOutcome): string => {
    const snap = stateRef.current;
    if (outcome === 'WALK FREE') {
      return "Go. But don't leave Paris.";
    }
    if (snap.contradictions.length > 0) {
      const top = [...snap.contradictions].sort(
        (a, b) => b.severity - a.severity || b.timestamp - a.timestamp
      )[0];
      return `${top.explanation} C'est fini, ${snap.suspects.suspect1}.`;
    }
    return CONFIG.ENDINGS.FALLBACK_ARREST_LINE;
  }, []);

  /** Fetches the Gemini closing line matched to game logic's outcome and concludes smoothly. */
  const concludeWithAccusation = useCallback(
    async (endReason: InterrogationEndReason, displayReason: string) => {
      if (concludingRef.current || stateRef.current.screen !== 'interrogation') {
        return;
      }
      concludingRef.current = true;
      clearReconnectTimer();
      pendingGoAwayReconnectRef.current = false;
      setConnectionLostExhausted(false);

      const snapshot = stateRef.current;
      clearHesitationTimer();
      micRef.current?.stopTransmitting();
      closingAudioReceivedRef.current = false;
      closingTransitionStartedRef.current = false;

      // Flush any pending/in-flight Analyst check (max 2.5 s) BEFORE computing final verdict/stats.
      if (analystDebounceRef.current !== null && pendingAnalystSlotRef.current !== null) {
        window.clearTimeout(analystDebounceRef.current);
        analystDebounceRef.current = null;
        const slotToFlush = pendingAnalystSlotRef.current;
        pendingAnalystSlotRef.current = null;
        const flushed = runAnalystCheckRef.current?.(slotToFlush) ?? null;
        if (flushed) {
          activeAnalystPromiseRef.current = flushed;
        }
      }
      if (activeAnalystPromiseRef.current) {
        await Promise.race([
          activeAnalystPromiseRef.current,
          new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
        ]);
      }

      const freshSnapshot = stateRef.current;
      const outcome: ClosingOutcome =
        freshSnapshot.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD ? 'ARRESTED' : 'WALK FREE';
      const fallbackLine = buildImmediateClosingFallback(outcome);

      logInterrogationEndReason(endReason, outcome);
      logCall('useInterrogationController.concludeWithAccusation', {
        endReason,
        displayReason,
        outcome,
        suspicion: freshSnapshot.suspicion,
      });

      dispatch({ type: outcome === 'ARRESTED' ? 'BEGIN_ARREST_SEQUENCE' : 'BEGIN_END_SEQUENCE' });

      let closingLine: string = fallbackLine;
      try {
        const resp = await requestClosingLine({
          outcome,
          suspicion: freshSnapshot.suspicion,
          suspects: freshSnapshot.suspects,
          statements: collectAllStatements(),
          contradictions: freshSnapshot.contradictions.map((c) => ({
            earlier_quote: c.earlier_quote,
            new_quote: c.new_quote,
            explanation: c.explanation,
            severity: c.severity,
          })),
        });
        if (resp.line.trim()) {
          closingLine = resolveConsistentClosingLine(outcome, resp.line, fallbackLine);
        }
      } catch (error) {
        logError('Closing verdict-line request failed; using fallback quote', error);
      }

      if (stateRef.current.screen !== 'interrogation') {
        return;
      }

      pendingClosingLineRef.current = closingLine;
      const canSpeakClosing =
        stateRef.current.connectionStatus === 'connected' && Boolean(liveClientRef.current?.isConnected());

      if (!canSpeakClosing) {
        runClosingSubtitleFallback(displayReason, closingLine);
        return;
      }

      suppressIntermediateModelAudioRef.current = false;
      playerRef.current?.clear();
      pendingVerdictAfterAudioRef.current = displayReason;
      const verdictToolArg = outcome === 'ARRESTED' ? 'arrest' : 'release';
      liveClientRef.current?.sendContextText(
        `[VERDICT DECIDED BY GAME LOGIC: ${outcome}. Deliver this exact closing line dramatically as your final statement and call end_interrogation(verdict="${verdictToolArg}", closing_line="${closingLine.replace(/"/g, '\\"')}"), then stop: "${closingLine}"]`,
        true
      );

      clearClosingTimers();
      fallbackVerdictTimerRef.current = window.setTimeout(() => {
        if (!closingAudioReceivedRef.current) {
          runClosingSubtitleFallback(displayReason, pendingClosingLineRef.current ?? closingLine);
        } else if (!playerRef.current?.isPlaying()) {
          postAudioTimerRef.current = window.setTimeout(() => {
            runFadeToVerdict(displayReason, pendingClosingLineRef.current ?? closingLine);
          }, CONFIG.GAME_RULES.CLOSING_POST_AUDIO_HOLD_MS);
        }
      }, CONFIG.GAME_RULES.CLOSING_NO_AUDIO_TIMEOUT_MS);
    },
    [
      buildImmediateClosingFallback,
      clearClosingTimers,
      clearHesitationTimer,
      clearReconnectTimer,
      collectAllStatements,
      dispatch,
      logInterrogationEndReason,
      runClosingSubtitleFallback,
      runFadeToVerdict,
    ]
  );

  /** Generates and delivers the ONE final follow-up question (Round 5 end, Tier 4, or `?test=1` `T`). */
  const triggerFinalFollowUp = useCallback(
    async (offTheRecord = false) => {
      if (
        finalFollowUpPhaseRef.current !== 'idle' ||
        stateRef.current.isClosingForArrest ||
        stateRef.current.isEndingInterrogation ||
        stateRef.current.screen !== 'interrogation'
      ) {
        return;
      }

      finalFollowUpPhaseRef.current = 'generating';
      const snapshot = stateRef.current;
      const isOffTheRecord = offTheRecord || getEscalationTier(snapshot.suspicion).id === 'tier4';
      logCall('useInterrogationController.triggerFinalFollowUp', {
        suspect1: snapshot.suspects.suspect1,
        suspicion: snapshot.suspicion,
        isOffTheRecord,
      });

      dispatch({ type: 'SET_FINAL_FOLLOWUP', active: true });
      dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });

      let question = `${snapshot.suspects.suspect1}, before I close this file, explain the biggest gap in your movements between the kitchen, the terrace, and 21:45.`;
      let weakPoint = 'Timeline gap between locations';

      try {
        const followUp = await requestFinalFollowUp({
          suspects: snapshot.suspects,
          caseSummary: CONFIG.CASE_FILE.summary,
          revealedEvidence: collectRevealedEvidence(),
          statements: collectAllStatements(),
        });
        if (followUp.question.trim()) {
          question = followUp.question.trim();
        }
        if (followUp.weakPoint.trim()) {
          weakPoint = followUp.weakPoint.trim();
        }
      } catch (error) {
        logError('Final follow-up generation failed; using fallback question', error);
      }

      if (
        stateRef.current.screen !== 'interrogation' ||
        stateRef.current.isClosingForArrest
      ) {
        return;
      }

      finalFollowUpPhaseRef.current = 'awaiting_answer';
      finalFollowUpAskedSeqRef.current = answerSeqRef.current;
      dispatch({
        type: 'ADD_NOTEBOOK_ENTRY',
        entry: {
          kind: 'followup',
          speaker: isOffTheRecord ? 'OFF THE RECORD · FINAL Q' : 'FINAL QUESTION',
          text: `Focusing on: ${weakPoint}`,
          isFinal: true,
        },
      });

      const leadIn = isOffTheRecord
        ? 'Start by saying "Let\'s talk off the record." The CCTV is off and the handcuffs are on the table in front of them. Then ask '
        : 'Ask ';
      const promptCue = `[FINAL FOLLOW-UP QUESTION: ${leadIn}${snapshot.suspects.suspect1} this one final question about the weakest point in their story: "${question}" Do NOT call any tools yet; wait for their answer.]`;
      if (stateRef.current.isInspectorSpeaking || Boolean(playerRef.current?.isPlaying())) {
        pendingSilentNotesRef.current.push(promptCue);
      } else {
        liveClientRef.current?.sendContextText(promptCue, true);
      }
    },
    [collectAllStatements, collectRevealedEvidence, dispatch]
  );

  /** Triggers immediate arrest sequence via the unified closing-line pipeline when suspicion hits 100. */
  const triggerArrestSequence = useCallback(
    (sourceReason: string) => {
      const current = stateRef.current;
      if (current.isClosingForArrest || concludingRef.current || current.screen !== 'interrogation') {
        return;
      }
      logCall('useInterrogationController.triggerArrestSequence', { sourceReason });
      dispatch({
        type: 'ADD_NOTEBOOK_ENTRY',
        entry: {
          kind: 'system',
          speaker: 'CASE ALERT',
          text: 'Suspicion reached 100/100 — Arrest imminent!',
          isFinal: true,
        },
      });
      void concludeWithAccusation('suspicion_100', 'Shared suspicion hit 100 — ARRESTED.');
    },
    [concludeWithAccusation, dispatch]
  );

  /** Sends a behaviour context note to Inspector Deshmukh whenever suspicion crosses a tier boundary. */
  const handleEscalationTransition = useCallback(
    (nextSuspicion: number, fromTestJump = false) => {
      const nextTier = getEscalationTier(nextSuspicion);
      if (nextTier.id === lastEscalationTierIdRef.current) {
        return;
      }
      const previousId = lastEscalationTierIdRef.current;
      lastEscalationTierIdRef.current = nextTier.id;

      logCall('useInterrogationController.escalationTierChange', {
        from: previousId,
        to: nextTier.id,
        label: nextTier.label,
        suspicion: nextSuspicion,
        fromTestJump,
      });

      if (nextTier.id === 'arrest') {
        return;
      }

      dispatch({
        type: 'ADD_NOTEBOOK_ENTRY',
        entry: {
          kind: 'system',
          speaker: 'CASE STATUS',
          text: `${nextTier.label.toUpperCase()} (${nextSuspicion}/100)${
            nextTier.id === 'tier4' ? ' — CCTV OFF · OFF THE RECORD' : ''
          }`,
          isFinal: true,
        },
      });

      if (!stateRef.current.isClosingForArrest && !concludingRef.current && liveClientRef.current?.isConnected()) {
        if (fromTestJump && !stateRef.current.isInspectorSpeaking && !stateRef.current.isInspectorThinking) {
          liveClientRef.current.sendContextText(nextTier.inspectorCue, true);
        } else {
          pendingSilentNotesRef.current.push(nextTier.inspectorCue);
        }
      }
    },
    [dispatch]
  );

  /** Applies suspicion delta, handles escalation tier shifts, and triggers arrest at 100. */
  const applySuspicion = useCallback(
    (amount: number, reason: string) => {
      logCall('useInterrogationController.applySuspicion', { amount, reason });
      const projected = Math.min(
        CONFIG.GAME_RULES.MAX_SUSPICION,
        Math.max(0, stateRef.current.suspicion + Math.round(amount))
      );
      dispatch({ type: 'ADD_SUSPICION', amount, reason });

      if (suspicionEventTimerRef.current !== null) {
        window.clearTimeout(suspicionEventTimerRef.current);
      }
      suspicionEventTimerRef.current = window.setTimeout(() => {
        dispatch({ type: 'CLEAR_SUSPICION_EVENT' });
      }, CONFIG.UI_TIMINGS.SUSPICION_DELTA_MS);

      if (projected >= CONFIG.GAME_RULES.ARREST_THRESHOLD) {
        triggerArrestSequence(reason);
      } else {
        handleEscalationTransition(projected, false);
      }
    },
    [dispatch, handleEscalationTransition, triggerArrestSequence]
  );

  /** Starts the tier-aware hesitation timer (5 s in Tiers 1-2, 3 s in Prime Suspect / Final Warning). */
  const startHesitationTimer = useCallback(
    (overrideMs?: number) => {
      const current = stateRef.current;
      const roundKey = current.isFinalFollowUp ? 'final' : String(current.round);
      if (
        current.screen !== 'interrogation' ||
        current.connectionStatus !== 'connected' ||
        !liveClientRef.current?.isConnected() ||
        current.isClosingForArrest ||
        current.isEndingInterrogation ||
        concludingRef.current ||
        current.activeSpeaker !== null ||
        current.isInspectorSpeaking ||
        Boolean(playerRef.current?.isPlaying()) ||
        current.isInspectorThinking ||
        hesitationPenalizedRoundKeyRef.current === roundKey
      ) {
        return;
      }

      const timeoutMs =
        overrideMs ??
        pausedHesitationMsRef.current ??
        getEscalationTier(current.suspicion).hesitationMs;
      clearHesitationTimer(true);
      const timeoutSec = Math.ceil(timeoutMs / 1000);
      const deadline = Date.now() + timeoutMs;
      hesitationDeadlineRef.current = deadline;
      dispatch({
        type: 'SET_HESITATION_SECONDS',
        seconds: timeoutSec,
      });

      hesitationIntervalRef.current = window.setInterval(() => {
        const latest = stateRef.current;
        const latestRoundKey = latest.isFinalFollowUp ? 'final' : String(latest.round);
        if (
          latest.connectionStatus !== 'connected' ||
          !liveClientRef.current?.isConnected()
        ) {
          pauseHesitationTimer();
          return;
        }
        if (
          latest.screen !== 'interrogation' ||
          latest.activeSpeaker !== null ||
          latest.isInspectorSpeaking ||
          Boolean(playerRef.current?.isPlaying()) ||
          latest.isInspectorThinking ||
          latest.isClosingForArrest ||
          latest.isEndingInterrogation ||
          concludingRef.current ||
          hesitationPenalizedRoundKeyRef.current === latestRoundKey
        ) {
          clearHesitationTimer(true);
          return;
        }

        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          clearHesitationTimer(true);
          hesitationPenalizedRoundKeyRef.current = latestRoundKey;
          const targetSlot = latest.currentSuspect ?? 'suspect1';
          const targetName = latest.suspects[targetSlot];
          logInfo('Hesitation timeout triggered (silent penalty, max 1/round)', {
            targetName,
            roundKey: latestRoundKey,
            timeoutSec,
          });
          dispatch({
            type: 'ADD_NOTEBOOK_ENTRY',
            entry: {
              kind: 'system',
              speaker: 'PENALTY',
              text: `${targetName} hesitated too long (+${CONFIG.GAME_RULES.SUSPICION_DELTAS.HESITATED} suspicion)`,
              isFinal: true,
            },
          });
          applySuspicion(CONFIG.GAME_RULES.SUSPICION_DELTAS.HESITATED, 'hesitated');
          // Do NOT trigger a new Moreau turn on hesitation; weave it silently into his next question.
          pendingSilentNotesRef.current.push(
            `${targetName} hesitated over ${timeoutSec}s before answering; you may mention it dryly in your next question.`
          );
          return;
        }

        dispatch({
          type: 'SET_HESITATION_SECONDS',
          seconds: Math.ceil(remainingMs / 1000),
        });
      }, 250);
    },
    [applySuspicion, clearHesitationTimer, dispatch, pauseHesitationTimer]
  );

  /** Handles the post-turn transition once BOTH `turnComplete` and audio playback end. */
  const handleInspectorFullyIdle = useCallback(() => {
    logCall('useInterrogationController.handleInspectorFullyIdle', {
      hasPendingVerdict: Boolean(pendingVerdictAfterAudioRef.current),
      pendingSilentNotesCount: pendingSilentNotesRef.current.length,
    });
    dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: false });
    dispatch({ type: 'FINALIZE_TRANSCRIPT_TURN', speaker: 'INSPECTOR' });

    if (pendingVerdictAfterAudioRef.current) {
      const reason = pendingVerdictAfterAudioRef.current;
      // Hold for 1.5 s after the output audio queue is completely empty before fading to black.
      if (closingAudioReceivedRef.current) {
        clearClosingTimers();
        postAudioTimerRef.current = window.setTimeout(() => {
          runFadeToVerdict(reason, pendingClosingLineRef.current ?? undefined);
        }, CONFIG.GAME_RULES.CLOSING_POST_AUDIO_HOLD_MS);
      }
      return;
    }

    if (pendingGoAwayReconnectRef.current && !concludingRef.current) {
      pendingGoAwayReconnectRef.current = false;
      logInfo('Executing deferred GoAway seamless reconnect after Inspector turn');
      void openLiveConnectionRef.current?.({ isReconnect: true });
      return;
    }

    const didSpeakThisTurn = inspectorSpokeThisTurnRef.current;
    inspectorSpokeThisTurnRef.current = false;
    if (didSpeakThisTurn) {
      startHesitationTimer();
    }
  }, [clearClosingTimers, dispatch, runFadeToVerdict, startHesitationTimer]);

  /** Invokes the server-side map-aware Gemini 4 Neon Analyst on the full statement log. */
  const runAnalystCheck = useCallback(
    async (speakerSlot: SuspectSlot) => {
      const snapshot = stateRef.current;
      const latestSpeaker = snapshot.suspects[speakerSlot];
      const latestSpeakerUpper = latestSpeaker.toUpperCase();
      const lastSuspectEntry = [...snapshot.transcript]
        .reverse()
        .find((entry) => entry.kind === 'dialogue' && entry.speaker.toUpperCase() === latestSpeakerUpper && entry.text.trim().length > 0);
      if (!lastSuspectEntry) {
        return;
      }
      const sig = `${lastSuspectEntry.id}:${lastSuspectEntry.text.trim()}`;
      if (sig === lastAnalyzedSignatureRef.current) {
        return;
      }
      lastAnalyzedSignatureRef.current = sig;

      const statements = collectAllStatements();

      if (statements.length < 2) {
        return;
      }

      logCall('useInterrogationController.runAnalystCheck', {
        latestSpeaker,
        statementCount: statements.length,
        priorStatementCount: priorStatementsRef.current.length,
      });

      const revealedEvidence = collectRevealedEvidence();
      const wasTravelFollowUp = pendingTravelFollowUpRef.current;
      pendingTravelFollowUpRef.current = false;

      dispatch({ type: 'SET_ANALYST_CHECKING', checking: true });
      try {
        const result = await requestAnalystCheck({
          suspects: snapshot.suspects,
          caseSummary: CONFIG.CASE_FILE.summary,
          revealedEvidence,
          statements,
          latestSpeaker,
          pendingTravelFollowUp: wasTravelFollowUp,
        });

        if (stateRef.current.screen !== 'interrogation') {
          return;
        }

        if (result.type === 'travel_time') {
          // Travel-time squeeze triggers a FOLLOW-UP first; next answer is graded if weak (+10).
          pendingTravelFollowUpRef.current = true;
          dispatch({
            type: 'ADD_NOTEBOOK_ENTRY',
            entry: {
              kind: 'followup',
              speaker: 'TRAVEL TIME CHECK',
              text:
                result.explanation ||
                'That museum route is tighter than the floor plan walking time — follow-up requested.',
              isFinal: true,
            },
          });

          if (!stateRef.current.isClosingForArrest && !concludingRef.current) {
            pendingSilentNotesRef.current.push(
              `Analyst travel-time follow-up: ${result.explanation}. Ask directly how they got there in time according to the Museum Map.`
            );
          }
          return;
        }

        if (result.type === 'vouching') {
          const delta = CONFIG.GAME_RULES.SUSPICION_DELTAS.VOUCHING;
          dispatch({
            type: 'ADD_NOTEBOOK_ENTRY',
            entry: {
              kind: 'followup',
              speaker: 'VOUCHING FLAG',
              text: `${result.explanation || `${latestSpeaker} vouched for their partner despite claiming they were apart.`} (+${delta} suspicion)`,
              isFinal: true,
            },
          });
          applySuspicion(delta, 'vouched for partner');

          if (!stateRef.current.isClosingForArrest && !concludingRef.current) {
            pendingSilentNotesRef.current.push(
              `Analyst vouching alert: ${result.explanation || `${latestSpeaker} claimed to know where their partner was despite claiming they were apart.`}. Pounce dryly: "For someone who was nowhere near him, you know a lot about where he was."`
            );
          }
          return;
        }

        if (result.type === 'contradiction' || result.contradiction) {
          const added =
            CONFIG.GAME_RULES.SUSPICION_DELTAS.CONTRADICTION_SEVERITY[result.severity] ?? 15;

          dispatch({
            type: 'ADD_CONTRADICTION',
            record: {
              speaker: result.speaker || latestSpeaker,
              earlier_quote: result.earlier_quote || 'Earlier statement',
              new_quote: result.new_quote || 'Latest statement',
              explanation: result.explanation || 'Conflicting statement detected.',
              severity: result.severity,
              suspicionAdded: added,
            },
          });

          if (contradictionFlashTimerRef.current !== null) {
            window.clearTimeout(contradictionFlashTimerRef.current);
          }
          contradictionFlashTimerRef.current = window.setTimeout(() => {
            dispatch({ type: 'CLEAR_CONTRADICTION_FLASH' });
          }, CONFIG.UI_TIMINGS.CONTRADICTION_FLASH_MS);

          applySuspicion(added, 'contradiction');

          if (!stateRef.current.isClosingForArrest && !concludingRef.current) {
            pendingSilentNotesRef.current.push(
              `Analyst note: ${result.explanation}. Confront them about this in your next question.`
            );
          }
          return;
        }

        if (result.type === 'weak_travel_followup') {
          const delta = CONFIG.GAME_RULES.SUSPICION_DELTAS.WEAK_TRAVEL_ANSWER;
          dispatch({
            type: 'ADD_NOTEBOOK_ENTRY',
            entry: {
              kind: 'system',
              speaker: 'TRAVEL TIME',
              text: `${result.explanation || 'Weak explanation for tight travel time.'} (+${delta} suspicion)`,
              isFinal: true,
            },
          });
          applySuspicion(delta, 'weak travel answer');
          return;
        }

        if (result.type === 'evasive') {
          const delta = CONFIG.GAME_RULES.SUSPICION_DELTAS.EVASIVE;
          dispatch({
            type: 'ADD_NOTEBOOK_ENTRY',
            entry: {
              kind: 'system',
              speaker: 'EVASIVE',
              text: `${result.explanation || `${latestSpeaker} dodged the question.`} (+${delta} suspicion)`,
              isFinal: true,
            },
          });
          applySuspicion(delta, 'evasive answer');
          return;
        }

        if (result.type === 'consistent') {
          applySuspicion(CONFIG.GAME_RULES.SUSPICION_DELTAS.CONSISTENT, 'consistent answer');
        }
      } catch (error) {
        logError('Analyst check failed during interrogation', error);
      } finally {
        dispatch({ type: 'SET_ANALYST_CHECKING', checking: false });
      }
    },
    [applySuspicion, collectAllStatements, collectRevealedEvidence, dispatch]
  );
  runAnalystCheckRef.current = runAnalystCheck;

  /** Executes a batch of tool calls emitted by Inspector Deshmukh. */
  const handleToolCalls = useCallback(
    (calls: FunctionCall[]) => {
      logCall('useInterrogationController.handleToolCalls', {
        toolNames: calls.map((c) => c.name),
      });

      const client = liveClientRef.current;
      const snapshot = stateRef.current;

      for (const call of calls) {
        const args = (call.args ?? {}) as Record<string, unknown>;

        switch (call.name) {
          case 'update_suspicion': {
            const rawAmount = Number(args.amount ?? 0);
            const bounded = Math.max(
              CONFIG.GAME_RULES.INSPECTOR_TOOL_SUSPICION_MIN_DELTA,
              Math.min(CONFIG.GAME_RULES.INSPECTOR_TOOL_SUSPICION_MAX_DELTA, rawAmount)
            );
            const reason =
              typeof args.reason === 'string' && args.reason.trim()
                ? args.reason.trim()
                : 'inspector judgement';
            applySuspicion(bounded, reason);
            client?.sendToolResponse(call.id, call.name, {
              ok: true,
              newSuspicion: Math.max(0, Math.min(100, snapshot.suspicion + Math.round(bounded))),
            });
            break;
          }

          case 'reveal_evidence': {
            const match =
              typeof args.evidence_id === 'string'
                ? args.evidence_id.trim().toUpperCase().match(/E[1-5]/)
                : null;
            const rawId = match ? match[0] : '';
            const validEvidence = CONFIG.CASE_FILE.evidence.find((e) => e.id === rawId);
            if (!validEvidence) {
              client?.sendToolResponse(call.id, call.name, {
                ok: false,
                error: 'Unknown evidence_id. Use E1, E2, E3, E4, or E5.',
              });
              break;
            }
            dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: validEvidence.id as EvidenceId });
            if (evidenceToastTimerRef.current !== null) {
              window.clearTimeout(evidenceToastTimerRef.current);
            }
            evidenceToastTimerRef.current = window.setTimeout(() => {
              dispatch({ type: 'DISMISS_EVIDENCE_CARD' });
            }, CONFIG.UI_TIMINGS.EVIDENCE_TOAST_MS);
            client?.sendToolResponse(call.id, call.name, {
              ok: true,
              evidence_id: validEvidence.id,
              text: validEvidence.text.replace('Suspect 1', snapshot.suspects.suspect1),
            });
            break;
          }

          case 'set_current_suspect': {
            const name = typeof args.name === 'string' ? args.name : '';
            const slot = resolveSuspectSlot(name, snapshot.suspects);
            if (slot) {
              dispatch({ type: 'SET_CURRENT_SUSPECT', slot });
              client?.sendToolResponse(call.id, call.name, {
                ok: true,
                highlighted: snapshot.suspects[slot],
              });
            } else {
              client?.sendToolResponse(call.id, call.name, {
                ok: false,
                error: `Use "${snapshot.suspects.suspect1}" or "${snapshot.suspects.suspect2}".`,
              });
            }
            break;
          }

          case 'end_interrogation': {
            const expectedOutcome: ClosingOutcome =
              computeVerdict(snapshot.suspicion) === 'ARRESTED' ? 'ARRESTED' : 'WALK FREE';
            const toolVerdict =
              typeof args.verdict === 'string' ? args.verdict.trim().toLowerCase() : '';
            const toolVerdictMatches =
              !toolVerdict ||
              (expectedOutcome === 'ARRESTED'
                ? toolVerdict === 'arrest'
                : toolVerdict === 'release');
            const toolClosingLine =
              typeof args.closing_line === 'string' && args.closing_line.trim()
                ? args.closing_line.trim()
                : '';

            // Strict guard: only Round 5 complete, suspicion 100, or an already-active closing flow may end.
            const endingAuthorized =
              concludingRef.current ||
              snapshot.isClosingForArrest ||
              snapshot.isEndingInterrogation ||
              snapshot.suspicion >= CONFIG.GAME_RULES.ARREST_THRESHOLD ||
              (suspectAnswersCountRef.current >= CONFIG.GAME_RULES.TOTAL_ROUNDS &&
                finalFollowUpPhaseRef.current === 'completed');

            if (!endingAuthorized) {
              logInfo('Blocked premature end_interrogation tool call', {
                round: snapshot.round,
                roundsAnswered: suspectAnswersCountRef.current,
                suspicion: snapshot.suspicion,
              });
              client?.sendToolResponse(call.id, call.name, {
                ok: false,
                error:
                  'Cannot end interrogation yet. Continue questioning until Round 5 is finished or suspicion reaches 100.',
              });
              break;
            }

            if (
              toolVerdictMatches &&
              doesClosingLineMatchVerdict(expectedOutcome, toolClosingLine)
            ) {
              pendingClosingLineRef.current = toolClosingLine;
            }

            if (concludingRef.current || snapshot.isClosingForArrest || snapshot.isEndingInterrogation) {
              client?.sendToolResponse(call.id, call.name, { ok: true });
              break;
            }

            client?.sendToolResponse(call.id, call.name, { ok: true });
            const endReason: InterrogationEndReason =
              snapshot.suspicion >= CONFIG.GAME_RULES.ARREST_THRESHOLD
                ? 'suspicion_100'
                : 'round_5_complete';
            void concludeWithAccusation(
              endReason,
              endReason === 'suspicion_100'
                ? `Final suspicion ${snapshot.suspicion}/100 — ARRESTED.`
                : `All ${CONFIG.GAME_RULES.TOTAL_ROUNDS} rounds and final follow-up completed.`
            );
            break;
          }

          default:
            client?.sendToolResponse(call.id, call.name, {
              ok: false,
              error: `Unsupported tool: ${call.name}`,
            });
        }
      }
    },
    [applySuspicion, concludeWithAccusation, dispatch]
  );

  /** Handles Push-to-Talk button/key press for the chosen suspect. */
  const startTalking = useCallback(
    (slot: SuspectSlot) => {
      const current = stateRef.current;
      if (
        current.screen !== 'interrogation' ||
        current.connectionStatus !== 'connected' ||
        current.isClosingForArrest ||
        current.isEndingInterrogation ||
        current.activeSpeaker !== null
      ) {
        return;
      }

      const speakerName = current.suspects[slot];

      logCall('useInterrogationController.startTalking', { slot, speakerName });

      clearHesitationTimer(true);
      turnCompletePendingRef.current = false;
      inspectorSpokeThisTurnRef.current = false;
      inInputSystemCueRef.current = false;
      pttStartedAtRef.current = Date.now();
      lastSpeakerRef.current = slot;

      if (analystDebounceRef.current !== null) {
        window.clearTimeout(analystDebounceRef.current);
        analystDebounceRef.current = null;
      }

      // Immediately cut Inspector playback so the player can always interrupt with Space.
      playerRef.current?.clear();
      dispatch({ type: 'SET_INSPECTOR_SPEAKING', speaking: false });
      dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: false });
      dispatch({ type: 'SET_ACTIVE_SPEAKER', slot });
      dispatch({ type: 'FINALIZE_TRANSCRIPT_TURN', speaker: 'INSPECTOR' });

      liveClientRef.current?.beginPushToTalk(speakerName);
      const mic = micRef.current;
      if (mic) {
        if (mic.isReady()) {
          mic.startTransmitting(
            (base64Pcm) => liveClientRef.current?.sendAudioChunk(base64Pcm),
            (rms) => setMicAudioLevel(rms)
          );
        } else {
          void mic
            .init()
            .then(() => {
              if (stateRef.current.activeSpeaker === slot) {
                mic.startTransmitting(
                  (base64Pcm) => liveClientRef.current?.sendAudioChunk(base64Pcm),
                  (rms) => setMicAudioLevel(rms)
                );
              }
            })
            .catch((error) => {
              logError('Microphone unavailable when starting Push-to-Talk', error);
              dispatch({
                type: 'SET_CONNECTION_STATUS',
                status: 'connected',
                error: 'Microphone access unavailable — allow mic permission to answer by voice.',
              });
            });
        }
      }
    },
    [clearHesitationTimer, dispatch]
  );

  /** Handles Push-to-Talk release, attaches silent turn context, guards round progress, and queues Analyst check. */
  const stopTalking = useCallback(
    (slot: SuspectSlot) => {
      if (stateRef.current.activeSpeaker !== slot) {
        return;
      }
      const holdMs = Date.now() - pttStartedAtRef.current;
      logCall('useInterrogationController.stopTalking', { slot, holdMs });
      micRef.current?.stopTransmitting();
      setMicAudioLevel(0);
      dispatch({ type: 'SET_ACTIVE_SPEAKER', slot: null });

      if (stateRef.current.connectionStatus !== 'connected' || !liveClientRef.current?.isConnected()) {
        return;
      }

      // Ignore accidental < 250 ms taps so they never skip rounds.
      if (holdMs < 250) {
        liveClientRef.current.endPushToTalk();
        return;
      }

      const mySeq = ++answerSeqRef.current;

      // Case A: Player just answered the Final Follow-Up Question.
      if (
        finalFollowUpPhaseRef.current === 'awaiting_answer' &&
        finalFollowUpAskedSeqRef.current !== null &&
        mySeq > finalFollowUpAskedSeqRef.current
      ) {
        finalFollowUpPhaseRef.current = 'completed';
        suppressIntermediateModelAudioRef.current = true;
        pendingSilentNotesRef.current = [];
        dispatch({ type: 'SET_FINAL_FOLLOWUP', active: false });
        dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
        liveClientRef.current.endPushToTalk();

        if (analystDebounceRef.current !== null) {
          window.clearTimeout(analystDebounceRef.current);
        }
        pendingAnalystSlotRef.current = slot;
        analystDebounceRef.current = window.setTimeout(() => {
          analystDebounceRef.current = null;
          const targetSlot = pendingAnalystSlotRef.current ?? slot;
          pendingAnalystSlotRef.current = null;
          dispatch({
            type: 'FINALIZE_TRANSCRIPT_TURN',
            speaker: stateRef.current.suspects[targetSlot].toUpperCase(),
          });
          const checkPromise = runAnalystCheck(targetSlot);
          activeAnalystPromiseRef.current = checkPromise;
          void concludeWithAccusation(
            'round_5_complete',
            `All ${CONFIG.GAME_RULES.TOTAL_ROUNDS} rounds and final follow-up completed.`
          );
        }, CONFIG.GAME_RULES.ANALYST_TRANSCRIPT_DEBOUNCE_MS);
        return;
      }

      // Case B: Normal Rounds 1–5.
      dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
      if (!hasAnsweredCurrentQuestionRef.current) {
        hasAnsweredCurrentQuestionRef.current = true;
        suspectAnswersCountRef.current += 1;
        dispatch({ type: 'INCREMENT_ROUNDS_ANSWERED' });
      }

      const computedRound = Math.min(
        CONFIG.GAME_RULES.TOTAL_ROUNDS,
        suspectAnswersCountRef.current + 1
      );
      if (computedRound !== stateRef.current.round) {
        dispatch({ type: 'SET_ROUND', round: computedRound });
      }

      const drainedNotes = pendingSilentNotesRef.current.splice(0).join(' ');

      // Round 5 just answered: attach the ONE final follow-up question in the same turn.
      if (
        finalFollowUpPhaseRef.current === 'idle' &&
        suspectAnswersCountRef.current >= CONFIG.GAME_RULES.TOTAL_ROUNDS
      ) {
        finalFollowUpPhaseRef.current = 'awaiting_answer';
        finalFollowUpAskedSeqRef.current = mySeq;
        dispatch({ type: 'SET_FINAL_FOLLOWUP', active: true });

        const snap = stateRef.current;
        const prefetched = prefetchedFinalFollowUpRef.current;
        prefetchedFinalFollowUpRef.current = null;
        const weakPoint = prefetched?.weakPoint || 'Weakest point in your timeline';
        const finalQuestion =
          prefetched?.question ||
          `${snap.suspects.suspect1}, before I close this file, explain the single biggest gap in your movements between the kitchen, the terrace, and 21:45.`;

        dispatch({
          type: 'ADD_NOTEBOOK_ENTRY',
          entry: {
            kind: 'followup',
            speaker:
              getEscalationTier(snap.suspicion).id === 'tier4'
                ? 'OFF THE RECORD · FINAL Q'
                : 'FINAL QUESTION',
            text: `Focusing on: ${weakPoint}`,
            isFinal: true,
          },
        });

        const finalNote = `[Context for your next question — FINAL FOLLOW-UP QUESTION: ${drainedNotes ? `${drainedNotes} ` : ''}Ask ${snap.suspects.suspect1} this ONE final question about the weakest point in their story: "${finalQuestion}" Do NOT call any tools yet; wait for their answer.]`;
        liveClientRef.current.endPushToTalk(finalNote);
      } else {
        const unrevealed = CONFIG.CASE_FILE.evidence
          .map((e) => e.id)
          .filter((id) => !stateRef.current.revealedEvidence.includes(id));
        const evidenceHint =
          unrevealed.length > 0
            ? `Unrevealed evidence available: ${unrevealed.join(', ')} (consider revealing one when relevant).`
            : 'All evidence items are already revealed.';
        const turnCue = `[Context for your next question — Now Round ${computedRound} of ${CONFIG.GAME_RULES.TOTAL_ROUNDS}. ${evidenceHint}${drainedNotes ? ` ${drainedNotes}` : ''} Ask ONE short question, then stop and wait.]`;
        liveClientRef.current.endPushToTalk(turnCue);
      }

      if (analystDebounceRef.current !== null) {
        window.clearTimeout(analystDebounceRef.current);
      }
      pendingAnalystSlotRef.current = slot;
      analystDebounceRef.current = window.setTimeout(() => {
        analystDebounceRef.current = null;
        const targetSlot = pendingAnalystSlotRef.current ?? slot;
        pendingAnalystSlotRef.current = null;
        dispatch({
          type: 'FINALIZE_TRANSCRIPT_TURN',
          speaker: stateRef.current.suspects[targetSlot].toUpperCase(),
        });
        const checkPromise = runAnalystCheck(targetSlot);
        activeAnalystPromiseRef.current = checkPromise;
        void (async () => {
          await checkPromise;
          if (activeAnalystPromiseRef.current === checkPromise) {
            activeAnalystPromiseRef.current = null;
          }
        })();

        // Prefetch Final Question in the background after Round 4 so Round 5 -> Final Question is instant.
        if (
          suspectAnswersCountRef.current === CONFIG.GAME_RULES.TOTAL_ROUNDS - 1 &&
          !prefetchedFinalFollowUpRef.current &&
          finalFollowUpPhaseRef.current === 'idle'
        ) {
          const snap = stateRef.current;
          void requestFinalFollowUp({
            suspects: snap.suspects,
            caseSummary: CONFIG.CASE_FILE.summary,
            revealedEvidence: collectRevealedEvidence(),
            statements: collectAllStatements(),
          })
            .then((followUp) => {
              if (followUp.question.trim()) {
                prefetchedFinalFollowUpRef.current = {
                  question: followUp.question.trim(),
                  weakPoint: followUp.weakPoint.trim() || 'Unresolved timeline gap',
                };
              }
            })
            .catch((error) => {
              logError('Background final follow-up prefetch failed', error);
            });
        }
      }, CONFIG.GAME_RULES.ANALYST_TRANSCRIPT_DEBOUNCE_MS);
    },
    [
      collectAllStatements,
      collectRevealedEvidence,
      concludeWithAccusation,
      dispatch,
      runAnalystCheck,
    ]
  );

  /** Manually retries the Live API connection without losing round, suspicion, or notebook state. */
  const retryConnection = useCallback(() => {
    logCall('useInterrogationController.retryConnection', {
      hasOpenedOnce: hasOpenedOnceRef.current,
    });
    clearReconnectTimer();
    reconnectFailuresRef.current = 0;
    setReconnectAttempt(0);
    setConnectionLostExhausted(false);
    void openLiveConnectionRef.current?.({ isReconnect: hasOpenedOnceRef.current });
  }, [clearReconnectTimer]);

  /** Dismisses the dramatic evidence overlay card early. */
  const dismissEvidenceCard = useCallback(() => {
    logCall('useInterrogationController.dismissEvidenceCard', {});
    dispatch({ type: 'DISMISS_EVIDENCE_CARD' });
  }, [dispatch]);

  /** Ends the session manually via Moreau's closing-line step (never cuts abruptly to verdict). */
  const triggerEmergencyExit = useCallback(() => {
    logCall('useInterrogationController.triggerEmergencyExit', {});
    void concludeWithAccusation('end_early', 'Interrogation ended early by player.');
  }, [concludeWithAccusation]);

  /** Ends the interrogation after auto-reconnect failed 3 times, via Moreau's closing line. */
  const endAfterConnectionLost = useCallback(() => {
    logCall('useInterrogationController.endAfterConnectionLost', {});
    void concludeWithAccusation(
      'connection_lost_user_ended',
      'Interrogation ended after connection loss.'
    );
  }, [concludeWithAccusation]);

  /** `?test=1` helper: jumps suspicion directly to a tier preset and triggers escalation effects. */
  const jumpSuspicionForTest = useCallback(
    (targetValue: number) => {
      const clamped = Math.max(0, Math.min(CONFIG.GAME_RULES.MAX_SUSPICION, Math.round(targetValue)));
      const targetTier = getEscalationTier(clamped);
      logCall('useInterrogationController.jumpSuspicionForTest', {
        targetValue: clamped,
        tierId: targetTier.id,
      });

      if (targetTier.id !== 'tier4' && finalFollowUpPhaseRef.current === 'awaiting_answer') {
        finalFollowUpPhaseRef.current = 'idle';
        dispatch({ type: 'SET_FINAL_FOLLOWUP', active: false });
      }

      dispatch({
        type: 'SET_SUSPICION',
        value: clamped,
        reason: `test -> ${targetTier.label}`,
      });

      if (suspicionEventTimerRef.current !== null) {
        window.clearTimeout(suspicionEventTimerRef.current);
      }
      suspicionEventTimerRef.current = window.setTimeout(() => {
        dispatch({ type: 'CLEAR_SUSPICION_EVENT' });
      }, CONFIG.UI_TIMINGS.SUSPICION_DELTA_MS);

      if (clamped >= CONFIG.GAME_RULES.ARREST_THRESHOLD) {
        triggerArrestSequence('test jump to 100');
      } else {
        handleEscalationTransition(clamped, true);
      }
    },
    [dispatch, handleEscalationTransition, triggerArrestSequence]
  );

  /** `?test=1` helper: skips directly to the final follow-up question (`T` key). */
  const skipToFinalQuestionForTest = useCallback(() => {
    logCall('useInterrogationController.skipToFinalQuestionForTest', {});
    finalFollowUpPhaseRef.current = 'idle';
    void triggerFinalFollowUp(getEscalationTier(stateRef.current.suspicion).id === 'tier4');
  }, [triggerFinalFollowUp]);

  /** `?test=1` helper: jumps straight to the 3D Booking Room sequence (`M` key). */
  const jumpToBookingForTest = useCallback(() => {
    logCall('useInterrogationController.jumpToBookingForTest', {});
    concludingRef.current = true;
    if (stateRef.current.revealedEvidence.length === 0) {
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: 'E1' });
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: 'E2' });
    }
    dispatch({ type: 'SET_SUSPICION', value: CONFIG.GAME_RULES.MAX_SUSPICION, reason: 'test -> booking' });
    logInterrogationEndReason('test_jump_booking', 'ARRESTED');
    finalizeVerdict(
      'Test mode jump to booking sequence.',
      buildImmediateClosingFallback('ARRESTED')
    );
  }, [buildImmediateClosingFallback, dispatch, finalizeVerdict, logInterrogationEndReason]);

  /** `?test=1` helper: reveals a specific evidence exhibit (`E1`–`E5`) with the normal reveal animation. */
  const revealEvidenceForTest = useCallback(
    (evidenceId: EvidenceId) => {
      const valid = CONFIG.CASE_FILE.evidence.find((e) => e.id === evidenceId);
      if (!valid) return;
      logCall('useInterrogationController.revealEvidenceForTest', { evidenceId });
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId });
      if (evidenceToastTimerRef.current !== null) {
        window.clearTimeout(evidenceToastTimerRef.current);
      }
      evidenceToastTimerRef.current = window.setTimeout(() => {
        dispatch({ type: 'DISMISS_EVIDENCE_CARD' });
      }, CONFIG.UI_TIMINGS.EVIDENCE_TOAST_MS);
    },
    [dispatch]
  );

  /** `?test=1` helper: reveals the next unrevealed evidence item (`E1 -> E5`) for visual QA. */
  const cycleEvidenceForTest = useCallback(() => {
    const order: EvidenceId[] = ['E1', 'E2', 'E3', 'E4', 'E5'];
    const revealed = stateRef.current.revealedEvidence;
    const nextId = order.find((id) => !revealed.includes(id)) ?? order[0];
    logCall('useInterrogationController.cycleEvidenceForTest', { nextId });
    revealEvidenceForTest(nextId);
  }, [revealEvidenceForTest]);

  /** `?test=1` helper: jumps straight to the Walk-Free final screen (`W` key). */
  const jumpToWalkFreeForTest = useCallback(() => {
    logCall('useInterrogationController.jumpToWalkFreeForTest', {});
    concludingRef.current = true;
    if (stateRef.current.revealedEvidence.length === 0) {
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: 'E1' });
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: 'E2' });
    }
    dispatch({ type: 'SET_SUSPICION', value: 45, reason: 'test -> walk free' });
    logInterrogationEndReason('test_jump_walk_free', 'WALK FREE');
    finalizeVerdict(
      'Test mode jump to walk free ending.',
      buildImmediateClosingFallback('WALK FREE')
    );
  }, [buildImmediateClosingFallback, dispatch, finalizeVerdict, logInterrogationEndReason]);

  // Connect microphone, audio player, and Gemini 4 Live ONCE per interrogation mount.
  // Reconnections run imperatively via `openLiveConnectionRef` so round, suspicion, and notebook survive intact.
  useEffect(() => {
    if (state.screen !== 'interrogation') {
      return;
    }

    let cancelled = false;
    const { suspect1, suspect2 } = stateRef.current.suspects;
    logCall('useInterrogationController.connectLifecycle', { suspect1, suspect2 });

    suspectAnswersCountRef.current = 0;
    pendingVerdictAfterAudioRef.current = null;
    pendingClosingLineRef.current = null;
    pendingSilentNotesRef.current = [];
    hesitationDeadlineRef.current = null;
    pausedHesitationMsRef.current = null;
    hesitationPenalizedRoundKeyRef.current = null;
    hasAnsweredCurrentQuestionRef.current = false;
    pttStartedAtRef.current = 0;
    answerSeqRef.current = 0;
    finalFollowUpAskedSeqRef.current = null;
    prefetchedFinalFollowUpRef.current = null;
    suppressIntermediateModelAudioRef.current = false;
    lastAnalyzedSignatureRef.current = '';
    inInputSystemCueRef.current = false;
    openingAudioNudgedRef.current = false;
    awaitOpeningAudioRef.current = false;
    inspectorSpokeThisTurnRef.current = false;
    finalFollowUpPhaseRef.current = 'idle';
    concludingRef.current = false;
    pendingTravelFollowUpRef.current = false;
    endReasonLoggedRef.current = false;
    resumptionHandleRef.current = null;
    hasOpenedOnceRef.current = false;
    reconnectFailuresRef.current = 0;
    pendingGoAwayReconnectRef.current = false;
    handledFailureEpochRef.current = -1;
    lastEscalationTierIdRef.current = getEscalationTier(stateRef.current.suspicion).id;
    setReconnectAttempt(0);
    setConnectionLostExhausted(false);

    dispatch({ type: 'SET_CONNECTION_STATUS', status: 'connecting', error: null });

    const player = new PcmAudioPlayer({
      onSpeakingChange: (speaking) => {
        if (audioBridgeRef.current) {
          audioBridgeRef.current.current.isSpeaking = speaking;
          if (!speaking) {
            audioBridgeRef.current.current.level = 0;
          }
        }
        dispatch({ type: 'SET_INSPECTOR_SPEAKING', speaking });
        if (!speaking && turnCompletePendingRef.current) {
          turnCompletePendingRef.current = false;
          handleInspectorFullyIdle();
        }
      },
      onLevelChange: (rms) => {
        if (audioBridgeRef.current) {
          audioBridgeRef.current.current.level = rms;
        }
        setInspectorAudioLevel(rms);
      },
    });
    playerRef.current = player;

    const mic = new PcmMicCapture();
    micRef.current = mic;

    /** Builds a concise continuity recap when resuming without a valid server handle. */
    const buildContinuityRecap = (): string => {
      const snap = stateRef.current;
      const evidenceList =
        snap.revealedEvidence.length > 0 ? snap.revealedEvidence.join(', ') : 'none yet';
      const recentDialogue = snap.transcript
        .filter((e) => e.kind === 'dialogue' && e.text.trim().length > 0)
        .slice(-6)
        .map((e) => `${e.speaker}: "${e.text.trim()}"`)
        .join(' | ');
      return `[CONNECTION RESTORED — DO NOT restart Round 1. Continue seamlessly at Round ${snap.round} of ${CONFIG.GAME_RULES.TOTAL_ROUNDS} (suspect answers so far: ${suspectAnswersCountRef.current}). Current suspicion: ${snap.suspicion}/100. Evidence already revealed: ${evidenceList}.${recentDialogue ? ` Recent exchange: ${recentDialogue}.` : ''} Briefly acknowledge the brief line interruption in character (one short phrase) and continue questioning ${snap.suspects.suspect1}.]`;
    };

    /** Schedules an automatic reconnect up to `MAX_RECONNECT_ATTEMPTS`, preserving all state. */
    const scheduleAutoReconnect = (dropReason: string, epoch: number): void => {
      if (cancelled || concludingRef.current || stateRef.current.screen !== 'interrogation') {
        return;
      }
      if (epoch !== socketEpochRef.current || handledFailureEpochRef.current === epoch) {
        return;
      }
      handledFailureEpochRef.current = epoch;

      pauseHesitationTimer();
      mic.stopTransmitting();
      setMicAudioLevel(0);
      dispatch({ type: 'SET_ACTIVE_SPEAKER', slot: null });
      dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: false });

      const nextAttempt = reconnectFailuresRef.current + 1;
      const maxAttempts = CONFIG.LIVE_API.MAX_RECONNECT_ATTEMPTS;

      if (nextAttempt > maxAttempts) {
        logError('Live API auto-reconnect exhausted all attempts', new Error(dropReason), {
          attempts: maxAttempts,
        });
        setReconnectAttempt(maxAttempts);
        setConnectionLostExhausted(true);
        dispatch({ type: 'SET_CONNECTION_STATUS', status: 'error', error: 'Connection lost' });
        return;
      }

      reconnectFailuresRef.current = nextAttempt;
      setReconnectAttempt(nextAttempt);
      setConnectionLostExhausted(false);
      dispatch({
        type: 'SET_CONNECTION_STATUS',
        status: 'reconnecting',
        error: null,
      });

      const delayMs = CONFIG.LIVE_API.RECONNECT_BASE_DELAY_MS * nextAttempt;
      const forceFreshWithoutHandle = nextAttempt >= maxAttempts;
      logInfo('Scheduling Live API auto-reconnect', {
        attempt: nextAttempt,
        maxAttempts,
        delayMs,
        forceFreshWithoutHandle,
        hasHandle: Boolean(resumptionHandleRef.current),
      });

      clearReconnectTimer();
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        void openLiveConnection({ isReconnect: true, forceFreshWithoutHandle });
      }, delayMs);
    };

    /** Opens or resumes the Live API WebSocket without touching round/suspicion/notebook state. */
    const openLiveConnection = async ({
      isReconnect,
      forceFreshWithoutHandle = false,
    }: {
      isReconnect: boolean;
      forceFreshWithoutHandle?: boolean;
    }): Promise<void> => {
      if (cancelled || concludingRef.current || stateRef.current.screen !== 'interrogation') {
        return;
      }

      clearReconnectTimer();
      const myEpoch = socketEpochRef.current + 1;
      socketEpochRef.current = myEpoch;

      // Cleanly retire any previous socket (manualClose=true prevents spurious reconnect events).
      if (liveClientRef.current) {
        liveClientRef.current.close();
        liveClientRef.current = null;
      }

      const liveClient = new InspectorLiveClient();
      liveClientRef.current = liveClient;

      if (forceFreshWithoutHandle) {
        resumptionHandleRef.current = null;
      }
      const handleToUse = isReconnect ? (resumptionHandleRef.current ?? undefined) : undefined;

      dispatch({
        type: 'SET_CONNECTION_STATUS',
        status: isReconnect ? 'reconnecting' : 'connecting',
        error: null,
      });

      try {
        const tokenResp = await requestLiveToken(suspect1, suspect2, handleToUse);
        if (cancelled || myEpoch !== socketEpochRef.current || concludingRef.current) {
          return;
        }

        const isInitialOpen = !hasOpenedOnceRef.current;

        await liveClient.connect({
          token: tokenResp.token,
          model: tokenResp.model,
          resumptionHandle: handleToUse,
          handlers: {
            onOpen: () => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              hasOpenedOnceRef.current = true;
              reconnectFailuresRef.current = 0;
              setReconnectAttempt(0);
              setConnectionLostExhausted(false);
              pendingGoAwayReconnectRef.current = false;
              hasAnsweredCurrentQuestionRef.current = false;

              dispatch({
                type: 'SET_CONNECTION_STATUS',
                status: 'connected',
                error: micWarningRef.current,
              });

              if (!isInitialOpen && handleToUse) {
                // Resumed seamlessly with server handle: keep exact round, suspicion, and notebook intact.
                logInfo('Resumed Live API session seamlessly with handle', {
                  round: stateRef.current.round,
                  suspicion: stateRef.current.suspicion,
                });
                if (pausedHesitationMsRef.current !== null) {
                  startHesitationTimer(pausedHesitationMsRef.current);
                }
              }
            },
            onSetupComplete: () => {
              if (cancelled || myEpoch !== socketEpochRef.current || concludingRef.current) {
                return;
              }
              void resumeSharedAudioContext('moreau-setup-complete');
              if (isInitialOpen) {
                dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
                awaitOpeningAudioRef.current = true;
                openingAudioNudgedRef.current = false;
                const priorContext =
                  priorStatementsRef.current.length > 0
                    ? ` Earlier, your co-suspect told me: ${priorStatementsRef.current
                        .map((entry) => `${entry.speaker}: "${entry.text}"`)
                        .join(' ')}`
                    : '';
                liveClient.sendContextText(
                  `The suspect has entered the room. Open the interrogation now. Address ${suspect1} by name in 1–2 short sentences ending with one opening question.${priorContext} Do NOT call any tools on this opening turn.`,
                  true
                );
              } else if (!handleToUse) {
                // Reconnected fresh without a server handle: inject continuity recap so round & story continue.
                dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
                liveClient.sendContextText(buildContinuityRecap(), true);
              }
            },
            onAudioChunk: (base64Pcm) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              if (
                stateRef.current.activeSpeaker !== null ||
                suppressIntermediateModelAudioRef.current
              ) {
                return;
              }
              turnCompletePendingRef.current = false;
              hasAnsweredCurrentQuestionRef.current = false;
              clearHesitationTimer(true);
              inspectorSpokeThisTurnRef.current = true;
              awaitOpeningAudioRef.current = false;
              if (pendingVerdictAfterAudioRef.current) {
                closingAudioReceivedRef.current = true;
              }
              dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: false });
              player.enqueueBase64(base64Pcm);
            },
            onInputTranscription: (text) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              // Filter echoed bracketed desk context cues (`[Context for your next question ...]`)
              // so internal instructions never appear in the Notebook or reach the Analyst.
              let cleaned = '';
              for (const ch of text) {
                if (ch === '[') {
                  inInputSystemCueRef.current = true;
                  continue;
                }
                if (ch === ']') {
                  inInputSystemCueRef.current = false;
                  continue;
                }
                if (!inInputSystemCueRef.current) {
                  cleaned += ch;
                }
              }
              const trimmedClean = cleaned.replace(/\s{2,}/g, ' ').trim();
              if (!trimmedClean) {
                return;
              }
              const speakerName = stateRef.current.suspects[lastSpeakerRef.current].toUpperCase();
              dispatch({
                type: 'APPEND_TRANSCRIPT_DELTA',
                speaker: speakerName,
                text: cleaned,
                kind: 'dialogue',
              });
            },
            onOutputTranscription: (text) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              if (
                stateRef.current.activeSpeaker !== null ||
                suppressIntermediateModelAudioRef.current
              ) {
                return;
              }
              inspectorSpokeThisTurnRef.current = true;
              dispatch({
                type: 'APPEND_TRANSCRIPT_DELTA',
                speaker: 'INSPECTOR',
                text,
                kind: 'dialogue',
              });
            },
            onInterrupted: () => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              player.clear();
              turnCompletePendingRef.current = false;
              dispatch({ type: 'FINALIZE_TRANSCRIPT_TURN', speaker: 'INSPECTOR' });
            },
            onTurnComplete: () => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              hasAnsweredCurrentQuestionRef.current = false;
              if (suppressIntermediateModelAudioRef.current) {
                return;
              }
              if (
                awaitOpeningAudioRef.current &&
                !inspectorSpokeThisTurnRef.current &&
                !openingAudioNudgedRef.current
              ) {
                openingAudioNudgedRef.current = true;
                logInfo('Opening turn completed without audio; sending direct speech nudge');
                liveClient.sendContextText(
                  `Speak your short Round 1 opening question aloud to ${suspect1} now. Do NOT call any tools.`,
                  true
                );
                return;
              }
              if (player.isPlaying()) {
                turnCompletePendingRef.current = true;
              } else {
                handleInspectorFullyIdle();
              }
            },
            onToolCall: (calls) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              handleToolCalls(calls);
            },
            onSessionResumptionUpdate: (update) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              if (update.resumable && update.newHandle) {
                resumptionHandleRef.current = update.newHandle;
              }
            },
            onGoAway: (timeLeft) => {
              if (cancelled || myEpoch !== socketEpochRef.current || concludingRef.current) {
                return;
              }
              logInfo('Inspector GoAway received; preparing seamless reconnect', {
                timeLeft: timeLeft ?? 'unknown',
              });
              if (
                !stateRef.current.isInspectorSpeaking &&
                stateRef.current.activeSpeaker === null
              ) {
                pendingGoAwayReconnectRef.current = false;
                clearReconnectTimer();
                reconnectTimerRef.current = window.setTimeout(() => {
                  reconnectTimerRef.current = null;
                  void openLiveConnection({ isReconnect: true });
                }, 150);
              } else {
                pendingGoAwayReconnectRef.current = true;
              }
            },
            onError: (err) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              if (pendingVerdictAfterAudioRef.current || concludingRef.current) {
                return;
              }
              scheduleAutoReconnect(err.message, myEpoch);
            },
            onClose: (reason, code, wasManual) => {
              if (cancelled || myEpoch !== socketEpochRef.current) {
                return;
              }
              if (wasManual) {
                return;
              }
              if (pendingVerdictAfterAudioRef.current || concludingRef.current) {
                if (pendingVerdictAfterAudioRef.current) {
                  runClosingSubtitleFallback(
                    pendingVerdictAfterAudioRef.current,
                    pendingClosingLineRef.current ??
                      buildImmediateClosingFallback(
                        stateRef.current.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD
                          ? 'ARRESTED'
                          : 'WALK FREE'
                      )
                  );
                }
                return;
              }
              const codeSuffix = code ? ` [code ${code}]` : '';
              scheduleAutoReconnect(`Live session closed (${reason})${codeSuffix}`, myEpoch);
            },
          },
        });
      } catch (error) {
        if (cancelled || myEpoch !== socketEpochRef.current || concludingRef.current) {
          return;
        }
        if (handleToUse) {
          // Clear potentially expired handle so next reconnect opens cleanly with a continuity recap.
          resumptionHandleRef.current = null;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to connect voice interrogation session.';
        logError('Failed to connect/resume interrogation session', error, { isReconnect });
        scheduleAutoReconnect(message, myEpoch);
      }
    };

    openLiveConnectionRef.current = openLiveConnection;

    const boot = async (): Promise<void> => {
      micWarningRef.current = null;
      try {
        await player.init();
      } catch (playerError) {
        logError('Audio playback init warning (will retry on first chunk)', playerError);
      }

      // Initialize microphone concurrently so permission prompts never delay Moreau's opening line.
      void mic.init().catch((micError) => {
        if (cancelled) return;
        logError('Microphone init failed (continuing Live API connection without mic)', micError);
        micWarningRef.current =
          'Microphone unavailable or permission denied — Inspector can speak, but allow mic access to answer.';
        if (stateRef.current.connectionStatus === 'connected') {
          dispatch({
            type: 'SET_CONNECTION_STATUS',
            status: 'connected',
            error: micWarningRef.current,
          });
        }
      });

      await openLiveConnection({ isReconnect: false });
    };

    void boot();

    return () => {
      cancelled = true;
      openLiveConnectionRef.current = null;
      clearReconnectTimer();
      clearHesitationTimer();
      if (analystDebounceRef.current !== null) window.clearTimeout(analystDebounceRef.current);
      if (suspicionEventTimerRef.current !== null) window.clearTimeout(suspicionEventTimerRef.current);
      if (contradictionFlashTimerRef.current !== null) window.clearTimeout(contradictionFlashTimerRef.current);
      if (evidenceToastTimerRef.current !== null) window.clearTimeout(evidenceToastTimerRef.current);
      if (fallbackVerdictTimerRef.current !== null) window.clearTimeout(fallbackVerdictTimerRef.current);
      clearClosingTimers();
      liveClientRef.current?.close();
      liveClientRef.current = null;
      mic.dispose();
      player.dispose();
      micRef.current = null;
      playerRef.current = null;
    };
  }, [
    state.screen,
    buildImmediateClosingFallback,
    clearClosingTimers,
    clearHesitationTimer,
    clearReconnectTimer,
    dispatch,
    handleInspectorFullyIdle,
    handleToolCalls,
    pauseHesitationTimer,
    runClosingSubtitleFallback,
    startHesitationTimer,
  ]);

  return {
    inspectorAudioLevel,
    micAudioLevel,
    reconnectAttempt,
    maxReconnectAttempts: CONFIG.LIVE_API.MAX_RECONNECT_ATTEMPTS,
    connectionLostExhausted,
    startTalking,
    stopTalking,
    retryConnection,
    endAfterConnectionLost,
    dismissEvidenceCard,
    triggerEmergencyExit,
    jumpSuspicionForTest,
    skipToFinalQuestionForTest,
    jumpToBookingForTest,
    jumpToWalkFreeForTest,
    cycleEvidenceForTest,
    revealEvidenceForTest,
  };
}
