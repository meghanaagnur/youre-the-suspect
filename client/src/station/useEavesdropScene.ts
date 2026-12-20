/**
 * Eavesdrop & Glass Knock Timeline Hook (`client/src/station/useEavesdropScene.ts`)
 *
 * Feature:
 *   Drives Leo's full station lifecycle using either the dynamically generated
 *   10–12 line script built from the player's actual Voice Alibi with Leo OR the
 *   fallback timeline from `/story/case.ts`:
 *     `waiting` (seated on bench during 90s Alibi Prep)
 *     -> `rohan-entering` (walking through the door while TTS lines prefetch in parallel)
 *     -> `running` (audio-synced Inspector Moreau / Leo lines + glass knock window)
 *     -> `rohan-exiting` (walking out back to the Hall bench)
 *     -> `unlocked` (auto-enter door).
 *
 * Use cases:
 *   - Prefetch all lines in parallel via `POST /api/tts/line` (Moreau `Charon`, Leo `Puck`).
 *   - Play each line muffled at 1,200 Hz in sync with its caption (70% ≤ 1 m → 0% at 4 m,
 *     fixed 50% while seated on the bench).
 *   - Gracefully fall back to silent caption timing if any line fails, is late, or audio
 *     is suspended — the scene never waits or freezes.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { AnalystStatementItem } from '../../../shared/types.js';
import {
  formatLineForPlayer,
  STORY_CASE,
  type StoryBranch,
  type StorySpeaker,
  type StoryTimelineLine,
} from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { EavesdropAudioEngine, type EavesdropPrefetchItem } from './eavesdropAudio.js';
import { playDoorKnockSound } from './knockAudio.js';

/** Lifecycle phase of Leo's interrogation scene. */
export type EavesdropPhase =
  | 'waiting'
  | 'rohan-entering'
  | 'running'
  | 'rohan-exiting'
  | 'unlocked';

/** Displayed subtitle payload emitted to `EavesdropSubtitles`. */
export interface ActiveSubtitleLine {
  speaker: StorySpeaker | 'SFX';
  text: string;
  isKnockWindow: boolean;
}

/** Public state & actions returned by `useEavesdropScene`. */
export interface EavesdropSceneController {
  phase: EavesdropPhase;
  elapsedSec: number;
  currentLine: ActiveSubtitleLine | null;
  isKnockWindowOpen: boolean;
  knockUsed: boolean;
  knockSucceeded: boolean;
  /** True when Leo vouched for the player (no valid knock landed during the key moment). */
  leoVouched: boolean;
  knockSuspicionPenalty: number;
  vouchingSuspicionPenalty: number;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  unlockNoticeVisible: boolean;
  priorStatements: AnalystStatementItem[];
  triggerKnock: () => void;
  resetScene: () => void;
}

const OUTSIDE_REACTION_AUDIO_ID = '__outside-reaction';

/** Builds chronological `priorStatements` from the active timeline & branch. */
function buildTimelinePriorStatements(
  timeline: readonly StoryTimelineLine[],
  knockSucceeded: boolean,
  playerName: string
): AnalystStatementItem[] {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';
  return timeline
    .filter((line) => line.branch === 'shared' || line.branch === branch)
    .filter((line) => !(knockSucceeded && line.id === 'k1'))
    .map((line) => ({
      speaker: line.speaker,
      text: formatLineForPlayer(line.text, playerName),
    }));
}

/**
 * Builds the ordered TTS prefetch list (`shared` first so opening lines finish earliest,
 * followed by `no-knock`, `knock`, and the outside-window reaction line).
 *
 * @param timeline - Active Leo interrogation timeline.
 * @param playerName - Active Suspect 1 display name for placeholder substitution.
 * @returns Ordered list of prefetch items ready for `EavesdropAudioEngine.prefetchLines`.
 */
function buildPrefetchQueue(
  timeline: readonly StoryTimelineLine[],
  playerName: string
): EavesdropPrefetchItem[] {
  const shared = timeline.filter((l) => l.branch === 'shared');
  const noKnock = timeline.filter((l) => l.branch === 'no-knock');
  const knock = timeline.filter((l) => l.branch === 'knock');

  const items: EavesdropPrefetchItem[] = [...shared, ...noKnock, ...knock].map((line) => ({
    id: line.id,
    speaker: line.speaker,
    text: formatLineForPlayer(line.text, playerName),
  }));

  items.push({
    id: OUTSIDE_REACTION_AUDIO_ID,
    speaker: STORY_CASE.knockReactionLine.speaker,
    text: STORY_CASE.knockReactionLine.text,
  });

  return items;
}

/**
 * Runs Leo's bench wait, room entry (parallel TTS prefetch), audio-synced dynamic or
 * fallback interrogation timeline, glass knock window, and exit back to the Hall bench.
 *
 * @param started - True once Hall Alibi Prep has finished.
 * @param playerName - Active Suspect 1 display name.
 * @param customTimeline - Dynamically generated 10–12 line script (or `null` for default).
 * @param isGeneratingScript - True while waiting for `POST /api/alibi/generate-script`.
 * @param distanceToGlass - Live distance (meters) from player to the 6 m glass wall.
 * @param isSeatedOnBench - True when seated in the fixed bench-watch camera.
 * @param audioAudible - False while map modal is open or outside Hall exploration.
 * @returns Live eavesdrop state, animation progress values, penalties, and handlers.
 */
export function useEavesdropScene(
  started: boolean,
  playerName: string,
  customTimeline: StoryTimelineLine[] | null = null,
  isGeneratingScript = false,
  distanceToGlass = 99,
  isSeatedOnBench = false,
  audioAudible = true
): EavesdropSceneController {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [phase, setPhase] = useState<EavesdropPhase>('waiting');
  const [activeTimelineLine, setActiveTimelineLine] = useState<StoryTimelineLine | null>(null);
  const [knockUsed, setKnockUsed] = useState(false);
  const [knockSucceeded, setKnockSucceeded] = useState(false);
  const [showKnockSfx, setShowKnockSfx] = useState(false);
  const [showOutsideReaction, setShowOutsideReaction] = useState(false);
  const [rohanEnterProgress, setRohanEnterProgress] = useState(0);
  const [rohanExitProgress, setRohanExitProgress] = useState(0);
  const [unlockNoticeVisible, setUnlockNoticeVisible] = useState(false);

  const activeTimeline: readonly StoryTimelineLine[] = useMemo(
    () => (customTimeline && customTimeline.length > 0 ? customTimeline : STORY_CASE.timeline),
    [customTimeline]
  );

  const audioEngineRef = useRef<EavesdropAudioEngine | null>(null);
  if (audioEngineRef.current === null) {
    audioEngineRef.current = new EavesdropAudioEngine();
  }

  const lineAdvanceTimerRef = useRef<number | null>(null);
  const lineWatchdogTimerRef = useRef<number | null>(null);
  const knockBranchTimerRef = useRef<number | null>(null);
  const knockSfxTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const unlockNoticeTimerRef = useRef<number | null>(null);

  const runIdRef = useRef(0);
  const prefetchedKeyRef = useRef<string | null>(null);
  const phaseRef = useRef<EavesdropPhase>('waiting');
  const activeLineRef = useRef<StoryTimelineLine | null>(null);
  const knockUsedRef = useRef(false);
  const knockSucceededRef = useRef(false);
  const elapsedRef = useRef(0);
  const timelineRef = useRef<readonly StoryTimelineLine[]>(activeTimeline);
  const generatingRef = useRef(isGeneratingScript);
  const playerNameRef = useRef(playerName);

  phaseRef.current = phase;
  activeLineRef.current = activeTimelineLine;
  knockUsedRef.current = knockUsed;
  knockSucceededRef.current = knockSucceeded;
  elapsedRef.current = elapsedSec;
  timelineRef.current = activeTimeline;
  generatingRef.current = isGeneratingScript;
  playerNameRef.current = playerName;

  /** Clears all timers governing line progression and watchdogs. */
  const clearLineTimers = useCallback(() => {
    if (lineAdvanceTimerRef.current !== null) {
      window.clearTimeout(lineAdvanceTimerRef.current);
      lineAdvanceTimerRef.current = null;
    }
    if (lineWatchdogTimerRef.current !== null) {
      window.clearTimeout(lineWatchdogTimerRef.current);
      lineWatchdogTimerRef.current = null;
    }
    if (knockBranchTimerRef.current !== null) {
      window.clearTimeout(knockBranchTimerRef.current);
      knockBranchTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearLineTimers();
      if (knockSfxTimerRef.current !== null) window.clearTimeout(knockSfxTimerRef.current);
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (unlockNoticeTimerRef.current !== null) window.clearTimeout(unlockNoticeTimerRef.current);
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
    };
  }, [clearLineTimers]);

  // Continuously sync Web Audio muffled gain with distance to the glass and bench state.
  useEffect(() => {
    const canHearScene = audioAudible && phase === 'running';
    audioEngineRef.current?.setListenerState(distanceToGlass, isSeatedOnBench, canHearScene);
  }, [distanceToGlass, isSeatedOnBench, audioAudible, phase]);

  // Kick off Leo walking from the bench into the Interrogation Room once Alibi Prep finishes.
  useEffect(() => {
    if (started && phase === 'waiting') {
      logCall('useEavesdropScene.beginLeoEntry', {});
      setPhase('rohan-entering');
    }
  }, [started, phase]);

  // Prefetch all TTS lines in parallel once prep ends and the active script is finalized.
  useEffect(() => {
    if (!started || isGeneratingScript || phase === 'waiting' || phase === 'unlocked') return;
    const key = `${playerName}:${activeTimeline.map((l) => l.id).join(',')}`;
    if (prefetchedKeyRef.current === key) return;
    prefetchedKeyRef.current = key;
    const queue = buildPrefetchQueue(activeTimeline, playerName);
    audioEngineRef.current?.prefetchLines(queue);
  }, [started, isGeneratingScript, phase, activeTimeline, playerName]);

  // Stop audio cleanly if player enters the Interrogation Room or leaves the running scene.
  useEffect(() => {
    if (phase !== 'running') {
      audioEngineRef.current?.stopCurrent();
    }
  }, [phase]);

  /**
   * Plays one line of `sequence` at `index` in sync with its caption.
   * Uses muffled TTS audio when ready within `LINE_AUDIO_WAIT_MS`; otherwise
   * immediately shows the caption for its original fallback timing.
   */
  const playLineAt = useCallback(
    (
      sequence: readonly StoryTimelineLine[],
      index: number,
      runId: number,
      sequenceKind: 'shared' | 'no-knock' | 'knock'
    ): void => {
      if (runId !== runIdRef.current || phaseRef.current !== 'running') return;
      clearLineTimers();

      if (index >= sequence.length) {
        if (sequenceKind === 'shared') {
          const nextBranchKind: 'knock' | 'no-knock' = knockSucceededRef.current
            ? 'knock'
            : 'no-knock';
          const nextLines = timelineRef.current.filter((l) => l.branch === nextBranchKind);
          playLineAt(nextLines, 0, runId, nextBranchKind);
          return;
        }
        setActiveTimelineLine(null);
        setPhase('rohan-exiting');
        return;
      }

      const rawLine = sequence[index];
      const line: StoryTimelineLine = {
        ...rawLine,
        text: formatLineForPlayer(rawLine.text, playerNameRef.current),
      };
      const fallbackMs = Math.max(2500, (rawLine.endSec - rawLine.startSec) * 1000);
      const minHoldMs = rawLine.isKnockWindow
        ? CONFIG.EAVESDROP.MIN_KNOCK_WINDOW_SEC * 1000
        : 0;

      const engine = audioEngineRef.current;

      const runStep = async (): Promise<void> => {
        const buffer = engine
          ? await engine.waitForLineReady(rawLine.id, CONFIG.EAVESDROP.LINE_AUDIO_WAIT_MS)
          : null;

        if (runId !== runIdRef.current || phaseRef.current !== 'running') return;

        // Show caption and start audio in lockstep.
        setActiveTimelineLine(line);
        setElapsedSec(rawLine.startSec);
        const lineStartedAt = Date.now();

        let advanced = false;
        const advanceOnce = (): void => {
          if (advanced || runId !== runIdRef.current || phaseRef.current !== 'running') return;
          advanced = true;
          if (lineWatchdogTimerRef.current !== null) {
            window.clearTimeout(lineWatchdogTimerRef.current);
            lineWatchdogTimerRef.current = null;
          }
          playLineAt(sequence, index + 1, runId, sequenceKind);
        };

        if (buffer && engine) {
          const playRes = engine.playBuffer(buffer, () => {
            if (runId !== runIdRef.current || phaseRef.current !== 'running') return;
            const elapsedLineMs = Date.now() - lineStartedAt;
            const remainingMinHold = Math.max(0, minHoldMs - elapsedLineMs);
            const delayMs = Math.max(CONFIG.EAVESDROP.LINE_GAP_MS, remainingMinHold);
            lineAdvanceTimerRef.current = window.setTimeout(advanceOnce, delayMs);
          });

          if (playRes.started) {
            const safetyMs =
              Math.max(
                playRes.durationSec * 1000 + CONFIG.EAVESDROP.LINE_GAP_MS,
                minHoldMs
              ) + 2000;
            lineWatchdogTimerRef.current = window.setTimeout(() => {
              engine.stopCurrent();
              advanceOnce();
            }, safetyMs);
            return;
          }
        }

        // Non-blocking caption-only fallback (TTS failed, timed out, or AudioContext suspended).
        const silentHoldMs = Math.max(fallbackMs, minHoldMs);
        lineAdvanceTimerRef.current = window.setTimeout(advanceOnce, silentHoldMs);
      };

      void runStep();
    },
    [clearLineTimers]
  );

  // Animate Leo walking from the Hall bench through the door to the suspect chair.
  useEffect(() => {
    if (phase !== 'rohan-entering') return;

    const startTime = Date.now();
    const duration = CONFIG.ALIBI_PREP.ROHAN_WALK_IN_DURATION_MS;
    const interval = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startTime) / duration);
      setRohanEnterProgress(progress);
      if (progress >= 1 && !generatingRef.current) {
        window.clearInterval(interval);
        setElapsedSec(0);
        setPhase('running');
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [phase]);

  // Start the line-by-line audio-synced sequencer when entering `running`.
  useEffect(() => {
    if (phase !== 'running') return;

    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    const sharedLines = timelineRef.current.filter((l) => l.branch === 'shared');
    logCall('useEavesdropScene.startSequencer', {
      sharedCount: sharedLines.length,
      runId,
    });
    playLineAt(sharedLines, 0, runId, 'shared');

    return () => {
      if (runIdRef.current === runId) {
        runIdRef.current += 1;
      }
      clearLineTimers();
      audioEngineRef.current?.stopCurrent();
    };
  }, [phase, playLineAt, clearLineTimers]);

  // Animate Leo walking back out of the Interrogation Room to sit on the Hall bench.
  useEffect(() => {
    if (phase !== 'rohan-exiting') return;

    const startTime = Date.now();
    const duration = CONFIG.EAVESDROP.ROHAN_EXIT_DURATION_MS;
    const interval = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startTime) / duration);
      setRohanExitProgress(progress);
      if (progress >= 1) {
        window.clearInterval(interval);
        setPhase('unlocked');
        setUnlockNoticeVisible(true);
        if (unlockNoticeTimerRef.current !== null) {
          window.clearTimeout(unlockNoticeTimerRef.current);
        }
        unlockNoticeTimerRef.current = window.setTimeout(() => {
          setUnlockNoticeVisible(false);
        }, CONFIG.EAVESDROP.UNLOCK_NOTICE_MS);
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [phase]);

  const isKnockWindowOpen = Boolean(
    phase === 'running' && activeTimelineLine?.isKnockWindow && !knockUsed
  );

  const triggerKnock = useCallback(() => {
    if (phaseRef.current !== 'running' || knockUsedRef.current) return;

    const inWindow = Boolean(activeLineRef.current?.isKnockWindow);
    logCall('useEavesdropScene.triggerKnock', {
      elapsedSec: Number(elapsedRef.current.toFixed(1)),
      inWindow,
    });

    // Knock sound plays immediately at full volume (separate unfiltered AudioContext).
    playDoorKnockSound();
    setKnockUsed(true);
    setShowKnockSfx(true);

    if (knockSfxTimerRef.current !== null) {
      window.clearTimeout(knockSfxTimerRef.current);
    }
    knockSfxTimerRef.current = window.setTimeout(() => {
      setShowKnockSfx(false);
    }, CONFIG.EAVESDROP.KNOCK_FLASH_MS);

    if (inWindow) {
      audioEngineRef.current?.stopCurrent();
      clearLineTimers();
      const nextRunId = runIdRef.current + 1;
      runIdRef.current = nextRunId;
      knockSucceededRef.current = true;
      setKnockSucceeded(true);
      setActiveTimelineLine(null);

      // Brief beat for the crisp double knock before Moreau reacts & Leo stays disciplined.
      const knockLines = timelineRef.current.filter((l) => l.branch === 'knock');
      knockBranchTimerRef.current = window.setTimeout(() => {
        playLineAt(knockLines, 0, nextRunId, 'knock');
      }, 650);
    } else {
      setShowOutsideReaction(true);
      const cachedReaction = audioEngineRef.current?.getCachedBuffer(OUTSIDE_REACTION_AUDIO_ID);
      if (cachedReaction && audioEngineRef.current) {
        audioEngineRef.current.playBuffer(cachedReaction, () => {});
      }
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
      }
      reactionTimerRef.current = window.setTimeout(() => {
        setShowOutsideReaction(false);
      }, CONFIG.EAVESDROP.OUTSIDE_WINDOW_REACTION_MS);
    }
  }, [clearLineTimers, playLineAt]);

  const resetScene = useCallback(() => {
    logCall('useEavesdropScene.resetScene', {});
    runIdRef.current += 1;
    prefetchedKeyRef.current = null;
    clearLineTimers();
    if (knockSfxTimerRef.current !== null) window.clearTimeout(knockSfxTimerRef.current);
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    if (unlockNoticeTimerRef.current !== null) window.clearTimeout(unlockNoticeTimerRef.current);
    audioEngineRef.current?.resetCache();
    setElapsedSec(0);
    setActiveTimelineLine(null);
    setPhase('waiting');
    setKnockUsed(false);
    setKnockSucceeded(false);
    setShowKnockSfx(false);
    setShowOutsideReaction(false);
    setRohanEnterProgress(0);
    setRohanExitProgress(0);
    setUnlockNoticeVisible(false);
  }, [clearLineTimers]);

  const currentLine: ActiveSubtitleLine | null = useMemo(() => {
    if (showKnockSfx) {
      return {
        speaker: 'SFX',
        text: STORY_CASE.knockLine,
        isKnockWindow: false,
      };
    }
    if (showOutsideReaction) {
      return {
        speaker: STORY_CASE.knockReactionLine.speaker,
        text: STORY_CASE.knockReactionLine.text,
        isKnockWindow: false,
      };
    }
    if (!activeTimelineLine) {
      return null;
    }
    return {
      speaker: activeTimelineLine.speaker,
      text: activeTimelineLine.text,
      isKnockWindow: Boolean(activeTimelineLine.isKnockWindow && !knockUsed),
    };
  }, [showKnockSfx, showOutsideReaction, activeTimelineLine, knockUsed]);

  const priorStatements = useMemo(
    () => buildTimelinePriorStatements(activeTimeline, knockSucceeded, playerName),
    [activeTimeline, knockSucceeded, playerName]
  );

  // Without a valid knock during the key moment, Leo vouches for the player (+10 suspicion).
  const leoVouched = !knockSucceeded;
  const knockSuspicionPenalty = knockUsed ? CONFIG.EAVESDROP.KNOCK_SUSPICION_COST : 0;
  const vouchingSuspicionPenalty = leoVouched ? CONFIG.GAME_RULES.SUSPICION_DELTAS.VOUCHING : 0;

  return {
    phase,
    elapsedSec,
    currentLine,
    isKnockWindowOpen,
    knockUsed,
    knockSucceeded,
    leoVouched,
    knockSuspicionPenalty,
    vouchingSuspicionPenalty,
    rohanEnterProgress,
    rohanExitProgress,
    unlockNoticeVisible,
    priorStatements,
    triggerKnock,
    resetScene,
  };
}
