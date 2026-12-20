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
  SuspectSlot,
} from '../../../shared/types.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import { PcmMicCapture } from '../audio/pcmCapture.js';
import { PcmAudioPlayer } from '../audio/pcmPlayback.js';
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
  startTalking: (slot: SuspectSlot) => void;
  stopTalking: (slot: SuspectSlot) => void;
  retryConnection: () => void;
  dismissEvidenceCard: () => void;
  triggerEmergencyExit: () => void;
  jumpSuspicionForTest: (value: number) => void;
  skipToFinalQuestionForTest: () => void;
  jumpToBookingForTest: () => void;
  jumpToWalkFreeForTest: () => void;
  cycleEvidenceForTest: () => void;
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
  const [connectionAttempt, setConnectionAttempt] = useState(0);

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
  const queuedAnalystNoteRef = useRef<string | null>(null);
  const hesitationIntervalRef = useRef<number | null>(null);
  const hesitationPenalizedThisTurnRef = useRef(false);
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

  /** Clears the active 5-second hesitation countdown timer. */
  const clearHesitationTimer = useCallback(() => {
    if (hesitationIntervalRef.current !== null) {
      window.clearInterval(hesitationIntervalRef.current);
      hesitationIntervalRef.current = null;
    }
    dispatch({ type: 'SET_HESITATION_SECONDS', seconds: null });
  }, [dispatch]);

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
    async (reason: string, immediate = false) => {
      if (concludingRef.current || stateRef.current.screen !== 'interrogation') {
        return;
      }
      concludingRef.current = true;
      const snapshot = stateRef.current;
      const outcome: ClosingOutcome =
        snapshot.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD ? 'ARRESTED' : 'WALK FREE';
      const fallbackLine = buildImmediateClosingFallback(outcome);

      logCall('useInterrogationController.concludeWithAccusation', {
        reason,
        outcome,
        suspicion: snapshot.suspicion,
        immediate,
      });

      clearHesitationTimer();
      micRef.current?.stopTransmitting();
      closingAudioReceivedRef.current = false;
      closingTransitionStartedRef.current = false;
      dispatch({ type: outcome === 'ARRESTED' ? 'BEGIN_ARREST_SEQUENCE' : 'BEGIN_END_SEQUENCE' });

      if (immediate) {
        finalizeVerdict(reason, fallbackLine);
        return;
      }

      // Flush any pending/in-flight Analyst check (max 2.5 s) so the final contradiction count is exact.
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
        stateRef.current.connectionStatus === 'connected' && Boolean(liveClientRef.current);

      if (!canSpeakClosing) {
        runClosingSubtitleFallback(reason, closingLine);
        return;
      }

      pendingVerdictAfterAudioRef.current = reason;
      const verdictToolArg = outcome === 'ARRESTED' ? 'arrest' : 'release';
      liveClientRef.current?.sendContextText(
        `[VERDICT DECIDED BY GAME LOGIC: ${outcome}. Deliver this exact closing line dramatically as your final statement and call end_interrogation(verdict="${verdictToolArg}", closing_line="${closingLine.replace(/"/g, '\\"')}"), then stop: "${closingLine}"]`,
        true
      );

      clearClosingTimers();
      fallbackVerdictTimerRef.current = window.setTimeout(() => {
        if (!closingAudioReceivedRef.current) {
          runClosingSubtitleFallback(reason, pendingClosingLineRef.current ?? closingLine);
        } else if (!playerRef.current?.isPlaying()) {
          postAudioTimerRef.current = window.setTimeout(() => {
            runFadeToVerdict(reason, pendingClosingLineRef.current ?? closingLine);
          }, CONFIG.GAME_RULES.CLOSING_POST_AUDIO_HOLD_MS);
        }
      }, CONFIG.GAME_RULES.CLOSING_NO_AUDIO_TIMEOUT_MS);
    },
    [
      buildImmediateClosingFallback,
      clearClosingTimers,
      clearHesitationTimer,
      collectAllStatements,
      dispatch,
      finalizeVerdict,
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
      const promptCue = `[FINAL FOLLOW-UP QUESTION: Call set_current_suspect("${snapshot.suspects.suspect1}"). ${leadIn}${snapshot.suspects.suspect1} this one final question about the weakest point in their story: "${question}" Do NOT call end_interrogation() yet; wait for their answer.]`;
      if (stateRef.current.isInspectorSpeaking) {
        queuedAnalystNoteRef.current = promptCue;
      } else {
        liveClientRef.current?.sendContextText(promptCue, true);
      }
    },
    [collectAllStatements, collectRevealedEvidence, dispatch]
  );

  /** Triggers immediate arrest sequence when shared suspicion reaches 100. */
  const triggerArrestSequence = useCallback(
    (sourceReason: string) => {
      const current = stateRef.current;
      if (current.isClosingForArrest || current.screen !== 'interrogation') {
        return;
      }
      logCall('useInterrogationController.triggerArrestSequence', { sourceReason });
      concludingRef.current = true;
      clearHesitationTimer();
      micRef.current?.stopTransmitting();
      dispatch({ type: 'BEGIN_ARREST_SEQUENCE' });
      dispatch({
        type: 'ADD_NOTEBOOK_ENTRY',
        entry: {
          kind: 'system',
          speaker: 'CASE ALERT',
          text: 'Suspicion reached 100/100 — Arrest imminent!',
          isFinal: true,
        },
      });

      closingAudioReceivedRef.current = false;
      closingTransitionStartedRef.current = false;
      const immediateLine = buildImmediateClosingFallback('ARRESTED');
      pendingClosingLineRef.current = immediateLine;
      pendingVerdictAfterAudioRef.current = 'Shared suspicion hit 100 — ARRESTED.';

      const canSpeak =
        current.connectionStatus === 'connected' && Boolean(liveClientRef.current);

      void requestClosingLine({
        outcome: 'ARRESTED',
        suspicion: CONFIG.GAME_RULES.MAX_SUSPICION,
        suspects: current.suspects,
        statements: collectAllStatements(),
        contradictions: current.contradictions.map((c) => ({
          earlier_quote: c.earlier_quote,
          new_quote: c.new_quote,
          explanation: c.explanation,
          severity: c.severity,
        })),
      })
        .then((resp) => {
          if (resp.line.trim()) {
            pendingClosingLineRef.current = resolveConsistentClosingLine(
              'ARRESTED',
              resp.line,
              immediateLine
            );
          }
        })
        .catch((error) => {
          logError('Arrest closing line request failed; using fallback quote', error);
        });

      if (!canSpeak) {
        runClosingSubtitleFallback(
          'Shared suspicion hit 100 — ARRESTED.',
          pendingClosingLineRef.current ?? immediateLine
        );
        return;
      }

      liveClientRef.current?.sendContextText(
        `[Suspicion reached 100. Deliver ONE short, theatrical closing arrest line naming the contradiction that sank ${current.suspects.suspect1} (e.g. "${immediateLine}") and call end_interrogation(verdict="arrest", closing_line="...").]`,
        true
      );

      clearClosingTimers();
      fallbackVerdictTimerRef.current = window.setTimeout(() => {
        if (!closingAudioReceivedRef.current) {
          runClosingSubtitleFallback(
            'Shared suspicion hit 100 — ARRESTED.',
            pendingClosingLineRef.current ?? immediateLine
          );
        } else if (!playerRef.current?.isPlaying()) {
          postAudioTimerRef.current = window.setTimeout(() => {
            runFadeToVerdict(
              'Shared suspicion hit 100 — ARRESTED.',
              pendingClosingLineRef.current ?? immediateLine
            );
          }, CONFIG.GAME_RULES.CLOSING_POST_AUDIO_HOLD_MS);
        }
      }, CONFIG.GAME_RULES.CLOSING_NO_AUDIO_TIMEOUT_MS);
    },
    [
      buildImmediateClosingFallback,
      clearClosingTimers,
      clearHesitationTimer,
      collectAllStatements,
      dispatch,
      runClosingSubtitleFallback,
      runFadeToVerdict,
    ]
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

      if (nextTier.id === 'tier4' && !fromTestJump && finalFollowUpPhaseRef.current === 'idle') {
        void triggerFinalFollowUp(true);
        return;
      }

      if (!stateRef.current.isClosingForArrest && liveClientRef.current) {
        if (stateRef.current.isInspectorSpeaking || stateRef.current.isInspectorThinking) {
          queuedAnalystNoteRef.current = nextTier.inspectorCue;
        } else {
          liveClientRef.current.sendContextText(nextTier.inspectorCue, fromTestJump);
        }
      }
    },
    [dispatch, triggerFinalFollowUp]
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
  const startHesitationTimer = useCallback(() => {
    const current = stateRef.current;
    if (
      current.screen !== 'interrogation' ||
      current.isClosingForArrest ||
      current.isEndingInterrogation ||
      current.activeSpeaker !== null ||
      hesitationPenalizedThisTurnRef.current
    ) {
      return;
    }

    clearHesitationTimer();
    const timeoutMs = getEscalationTier(current.suspicion).hesitationMs;
    const timeoutSec = Math.ceil(timeoutMs / 1000);
    const deadline = Date.now() + timeoutMs;
    dispatch({
      type: 'SET_HESITATION_SECONDS',
      seconds: timeoutSec,
    });

    hesitationIntervalRef.current = window.setInterval(() => {
      const latest = stateRef.current;
      if (
        latest.screen !== 'interrogation' ||
        latest.activeSpeaker !== null ||
        latest.isInspectorSpeaking ||
        latest.isClosingForArrest ||
        latest.isEndingInterrogation
      ) {
        clearHesitationTimer();
        return;
      }

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        clearHesitationTimer();
        hesitationPenalizedThisTurnRef.current = true;
        const targetSlot = latest.currentSuspect ?? 'suspect1';
        const targetName = latest.suspects[targetSlot];
        logInfo('Hesitation timeout triggered', { targetName, timeoutSec });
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
        liveClientRef.current?.sendContextText(
          `[${targetName} hesitated for more than ${timeoutSec} seconds before answering.]`,
          true
        );
        return;
      }

      dispatch({
        type: 'SET_HESITATION_SECONDS',
        seconds: Math.ceil(remainingMs / 1000),
      });
    }, 250);
  }, [applySuspicion, clearHesitationTimer, dispatch]);

  /** Handles the post-turn transition once BOTH `turnComplete` and audio playback end. */
  const handleInspectorFullyIdle = useCallback(() => {
    logCall('useInterrogationController.handleInspectorFullyIdle', {
      hasPendingVerdict: Boolean(pendingVerdictAfterAudioRef.current),
      hasQueuedNote: Boolean(queuedAnalystNoteRef.current),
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

    if (queuedAnalystNoteRef.current && !stateRef.current.isClosingForArrest) {
      const note = queuedAnalystNoteRef.current;
      queuedAnalystNoteRef.current = null;
      dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
      liveClientRef.current?.sendContextText(note, true);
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

          if (!stateRef.current.isClosingForArrest) {
            const followUpNote = `[Analyst travel-time follow-up: ${result.explanation}. Ask them directly how they got there in time according to the Museum Map.]`;
            if (stateRef.current.isInspectorSpeaking || stateRef.current.isInspectorThinking) {
              queuedAnalystNoteRef.current = followUpNote;
            } else {
              liveClientRef.current?.sendContextText(followUpNote, true);
            }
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

          if (!stateRef.current.isClosingForArrest) {
            const vouchNote = `[Analyst vouching alert: ${result.explanation || `${latestSpeaker} claimed to know where their partner was despite claiming they were apart.`}. Pounce on this immediately with dry French wit: "For someone who was nowhere near him, you know a lot about where he was."]`;
            if (stateRef.current.isInspectorSpeaking || stateRef.current.isInspectorThinking) {
              queuedAnalystNoteRef.current = vouchNote;
            } else {
              liveClientRef.current?.sendContextText(vouchNote, true);
            }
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

          if (!stateRef.current.isClosingForArrest) {
            const note = `[Analyst note: ${result.explanation}. Confront them about this now.]`;
            if (stateRef.current.isInspectorSpeaking || stateRef.current.isInspectorThinking) {
              queuedAnalystNoteRef.current = note;
            } else {
              liveClientRef.current?.sendContextText(note, true);
            }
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
            const rawId = typeof args.evidence_id === 'string' ? args.evidence_id.toUpperCase() : '';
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
            if (
              toolVerdictMatches &&
              doesClosingLineMatchVerdict(expectedOutcome, toolClosingLine)
            ) {
              pendingClosingLineRef.current = toolClosingLine;
            }

            if (
              finalFollowUpPhaseRef.current === 'idle' &&
              snapshot.suspicion < CONFIG.GAME_RULES.ARREST_THRESHOLD &&
              !snapshot.closingDramaActive
            ) {
              client?.sendToolResponse(call.id, call.name, {
                ok: false,
                note: 'One final follow-up question is required before ending.',
              });
              void triggerFinalFollowUp();
              break;
            }

            if (snapshot.isClosingForArrest || snapshot.isEndingInterrogation) {
              client?.sendToolResponse(call.id, call.name, { ok: true });
              break;
            }

            client?.sendToolResponse(call.id, call.name, { ok: true });
            void concludeWithAccusation(
              snapshot.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD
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
    [applySuspicion, concludeWithAccusation, dispatch, triggerFinalFollowUp]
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
      // Single-player room: Leo is an AI and is not in this room, so no out-of-turn penalty.
      const interrupted = false;

      logCall('useInterrogationController.startTalking', { slot, speakerName, interrupted });

      clearHesitationTimer();
      hesitationPenalizedThisTurnRef.current = false;
      lastSpeakerRef.current = slot;

      if (analystDebounceRef.current !== null) {
        window.clearTimeout(analystDebounceRef.current);
        analystDebounceRef.current = null;
      }

      // Stop Inspector audio cleanly if a suspect interrupts mid-sentence.
      if (playerRef.current?.isPlaying()) {
        playerRef.current.clear();
      }

      dispatch({ type: 'SET_ACTIVE_SPEAKER', slot });
      dispatch({ type: 'FINALIZE_TRANSCRIPT_TURN', speaker: 'INSPECTOR' });

      if (interrupted) {
        dispatch({
          type: 'ADD_NOTEBOOK_ENTRY',
          entry: {
            kind: 'system',
            speaker: 'PENALTY',
            text: `${speakerName} interrupted (+${CONFIG.GAME_RULES.SUSPICION_DELTAS.INTERRUPTED} suspicion)`,
            isFinal: true,
          },
        });
        applySuspicion(CONFIG.GAME_RULES.SUSPICION_DELTAS.INTERRUPTED, 'interrupted');
      }

      liveClientRef.current?.beginPushToTalk(speakerName, interrupted);
      const mic = micRef.current;
      if (mic) {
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
    },
    [applySuspicion, clearHesitationTimer, dispatch]
  );

  /** Handles Push-to-Talk release, flushes VAD, advances round, and queues Analyst check. */
  const stopTalking = useCallback(
    (slot: SuspectSlot) => {
      if (stateRef.current.activeSpeaker !== slot) {
        return;
      }
      logCall('useInterrogationController.stopTalking', { slot });
      micRef.current?.stopTransmitting();
      setMicAudioLevel(0);
      dispatch({ type: 'SET_ACTIVE_SPEAKER', slot: null });
      dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
      liveClientRef.current?.endPushToTalk();

      suspectAnswersCountRef.current += 1;
      dispatch({ type: 'INCREMENT_ROUNDS_ANSWERED' });
      const answersRequiredForRound5 = CONFIG.GAME_RULES.TOTAL_ROUNDS;
      const computedRound = Math.min(
        CONFIG.GAME_RULES.TOTAL_ROUNDS,
        suspectAnswersCountRef.current + 1
      );
      if (computedRound !== stateRef.current.round) {
        dispatch({ type: 'SET_ROUND', round: computedRound });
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
          if (
            stateRef.current.screen !== 'interrogation' ||
            stateRef.current.isClosingForArrest
          ) {
            return;
          }
          if (finalFollowUpPhaseRef.current === 'awaiting_answer') {
            finalFollowUpPhaseRef.current = 'completed';
            dispatch({ type: 'SET_FINAL_FOLLOWUP', active: false });
            void concludeWithAccusation('Final follow-up answered.');
          } else if (
            finalFollowUpPhaseRef.current === 'idle' &&
            suspectAnswersCountRef.current >= answersRequiredForRound5
          ) {
            void triggerFinalFollowUp();
          }
        })();
      }, CONFIG.GAME_RULES.ANALYST_TRANSCRIPT_DEBOUNCE_MS);
    },
    [concludeWithAccusation, dispatch, runAnalystCheck, triggerFinalFollowUp]
  );

  /** Retries connecting to the backend token endpoint and Live API. */
  const retryConnection = useCallback(() => {
    logCall('useInterrogationController.retryConnection', {});
    setConnectionAttempt((n) => n + 1);
  }, []);

  /** Dismisses the dramatic evidence overlay card early. */
  const dismissEvidenceCard = useCallback(() => {
    logCall('useInterrogationController.dismissEvidenceCard', {});
    dispatch({ type: 'DISMISS_EVIDENCE_CARD' });
  }, [dispatch]);

  /** Ends the session manually and fetches Gemini's outcome-matched closing line. */
  const triggerEmergencyExit = useCallback(() => {
    logCall('useInterrogationController.triggerEmergencyExit', {});
    void concludeWithAccusation('Interrogation concluded early.', true);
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
    finalizeVerdict(
      'Test mode jump to booking sequence.',
      buildImmediateClosingFallback('ARRESTED')
    );
  }, [buildImmediateClosingFallback, dispatch, finalizeVerdict]);

  /** `?test=1` helper: reveals the next unrevealed evidence item (`E1 -> E5`) for visual QA. */
  const cycleEvidenceForTest = useCallback(() => {
    const order: EvidenceId[] = ['E1', 'E2', 'E3', 'E4', 'E5'];
    const revealed = stateRef.current.revealedEvidence;
    const nextId = order.find((id) => !revealed.includes(id)) ?? order[0];
    logCall('useInterrogationController.cycleEvidenceForTest', { nextId });
    dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: nextId });
    if (evidenceToastTimerRef.current !== null) {
      window.clearTimeout(evidenceToastTimerRef.current);
    }
    evidenceToastTimerRef.current = window.setTimeout(() => {
      dispatch({ type: 'DISMISS_EVIDENCE_CARD' });
    }, CONFIG.UI_TIMINGS.EVIDENCE_TOAST_MS);
  }, [dispatch]);

  /** `?test=1` helper: jumps straight to the Walk-Free final screen (`W` key). */
  const jumpToWalkFreeForTest = useCallback(() => {
    logCall('useInterrogationController.jumpToWalkFreeForTest', {});
    concludingRef.current = true;
    if (stateRef.current.revealedEvidence.length === 0) {
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: 'E1' });
      dispatch({ type: 'REVEAL_EVIDENCE', evidenceId: 'E2' });
    }
    dispatch({ type: 'SET_SUSPICION', value: 45, reason: 'test -> walk free' });
    finalizeVerdict(
      'Test mode jump to walk free ending.',
      buildImmediateClosingFallback('WALK FREE')
    );
  }, [buildImmediateClosingFallback, dispatch, finalizeVerdict]);

  // Connect microphone, audio player, and Gemini 4 Live when entering Interrogation screen.
  useEffect(() => {
    if (state.screen !== 'interrogation') {
      return;
    }

    let cancelled = false;
    const { suspect1, suspect2 } = stateRef.current.suspects;
    logCall('useInterrogationController.connectLifecycle', {
      suspect1,
      suspect2,
      attempt: connectionAttempt,
    });

    suspectAnswersCountRef.current = 0;
    pendingVerdictAfterAudioRef.current = null;
    pendingClosingLineRef.current = null;
    queuedAnalystNoteRef.current = null;
    hesitationPenalizedThisTurnRef.current = false;
    inspectorSpokeThisTurnRef.current = false;
    finalFollowUpPhaseRef.current = 'idle';
    concludingRef.current = false;
    pendingTravelFollowUpRef.current = false;
    lastEscalationTierIdRef.current = getEscalationTier(stateRef.current.suspicion).id;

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

    const liveClient = new InspectorLiveClient();
    liveClientRef.current = liveClient;

    const boot = async (): Promise<void> => {
      let micWarning: string | null = null;
      try {
        await player.init();
      } catch (playerError) {
        logError('Audio playback init warning (will retry on first chunk)', playerError);
      }

      try {
        await mic.init();
      } catch (micError) {
        logError('Microphone init failed (continuing Live API connection without mic)', micError);
        micWarning =
          'Microphone unavailable or permission denied — Inspector can speak, but allow mic access to answer.';
      }

      try {
        const tokenResp = await requestLiveToken(suspect1, suspect2);
        if (cancelled) {
          return;
        }

        await liveClient.connect({
          token: tokenResp.token,
          model: tokenResp.model,
          handlers: {
            onOpen: () => {
              if (cancelled) {
                return;
              }
              dispatch({ type: 'SET_CONNECTION_STATUS', status: 'connected', error: micWarning });
              dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: true });
              const priorContext =
                priorStatementsRef.current.length > 0
                  ? ` Earlier, your co-suspect told me: ${priorStatementsRef.current
                      .map((entry) => `${entry.speaker}: "${entry.text}"`)
                      .join(' ')}`
                  : '';
              liveClient.sendContextText(
                `[Begin interrogation. Round 1 of ${CONFIG.GAME_RULES.TOTAL_ROUNDS}. Suspect 1 is ${suspect1} and Suspect 2 is ${suspect2}.${priorContext} Call set_current_suspect and ask your sharp opening question now.]`,
                true
              );
            },
            onAudioChunk: (base64Pcm) => {
              if (cancelled) {
                return;
              }
              inspectorSpokeThisTurnRef.current = true;
              if (pendingVerdictAfterAudioRef.current) {
                closingAudioReceivedRef.current = true;
              }
              dispatch({ type: 'SET_INSPECTOR_THINKING', thinking: false });
              player.enqueueBase64(base64Pcm);
            },
            onInputTranscription: (text) => {
              if (cancelled) {
                return;
              }
              const speakerName = stateRef.current.suspects[lastSpeakerRef.current].toUpperCase();
              dispatch({
                type: 'APPEND_TRANSCRIPT_DELTA',
                speaker: speakerName,
                text,
                kind: 'dialogue',
              });
            },
            onOutputTranscription: (text) => {
              if (cancelled) {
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
              if (cancelled) {
                return;
              }
              player.clear();
              turnCompletePendingRef.current = false;
              dispatch({ type: 'FINALIZE_TRANSCRIPT_TURN', speaker: 'INSPECTOR' });
            },
            onTurnComplete: () => {
              if (cancelled) {
                return;
              }
              if (player.isPlaying()) {
                turnCompletePendingRef.current = true;
              } else {
                handleInspectorFullyIdle();
              }
            },
            onToolCall: (calls) => {
              if (cancelled) {
                return;
              }
              handleToolCalls(calls);
            },
            onError: (err) => {
              if (!cancelled) {
                dispatch({
                  type: 'SET_CONNECTION_STATUS',
                  status: 'error',
                  error: err.message,
                });
              }
            },
            onClose: (reason, code) => {
              if (!cancelled && stateRef.current.screen === 'interrogation') {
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
                  return;
                }
                const codeSuffix = code ? ` [code ${code}]` : '';
                dispatch({
                  type: 'SET_CONNECTION_STATUS',
                  status: 'closed',
                  error: `Live session closed (${reason})${codeSuffix}.`,
                });
              }
            },
          },
        });
      } catch (error) {
        if (cancelled) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to start voice interrogation session.';
        logError('Failed to start interrogation session', error);
        dispatch({ type: 'SET_CONNECTION_STATUS', status: 'error', error: message });
      }
    };

    void boot();

    return () => {
      cancelled = true;
      clearHesitationTimer();
      if (analystDebounceRef.current !== null) window.clearTimeout(analystDebounceRef.current);
      if (suspicionEventTimerRef.current !== null) window.clearTimeout(suspicionEventTimerRef.current);
      if (contradictionFlashTimerRef.current !== null) window.clearTimeout(contradictionFlashTimerRef.current);
      if (evidenceToastTimerRef.current !== null) window.clearTimeout(evidenceToastTimerRef.current);
      if (fallbackVerdictTimerRef.current !== null) window.clearTimeout(fallbackVerdictTimerRef.current);
      clearClosingTimers();
      liveClient.close();
      mic.dispose();
      player.dispose();
      liveClientRef.current = null;
      micRef.current = null;
      playerRef.current = null;
    };
  }, [
    state.screen,
    connectionAttempt,
    buildImmediateClosingFallback,
    clearClosingTimers,
    clearHesitationTimer,
    dispatch,
    finalizeVerdict,
    handleInspectorFullyIdle,
    handleToolCalls,
    runClosingSubtitleFallback,
  ]);

  return {
    inspectorAudioLevel,
    micAudioLevel,
    startTalking,
    stopTalking,
    retryConnection,
    dismissEvidenceCard,
    triggerEmergencyExit,
    jumpSuspicionForTest,
    skipToFinalQuestionForTest,
    jumpToBookingForTest,
    jumpToWalkFreeForTest,
    cycleEvidenceForTest,
  };
}
