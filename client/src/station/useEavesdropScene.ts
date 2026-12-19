/**
 * Eavesdrop & Glass Knock Timeline Hook (`client/src/station/useEavesdropScene.ts`)
 *
 * Feature:
 *   Drives Leo's full station lifecycle using either the dynamically generated
 *   10–12 line script built from the player's actual Voice Alibi with Leo OR the
 *   fallback timeline from `/story/case.ts`:
 *     `waiting` (seated on bench during 90s Alibi Prep)
 *     -> `rohan-entering` (walking through the door into the Interrogation Room)
 *     -> `running` (alternating Inspector Moreau / Leo lines + glass knock window)
 *     -> `rohan-exiting` (walking out back to the Hall bench)
 *     -> `unlocked` (`[E] Your turn`).
 *
 * Use cases:
 *   - Support dynamic Gemini 4 Neon scripts where Leo sticks to his agreed alibi and
 *     either vouches for the player (no knock -> +10 suspicion) or stays disciplined (knock).
 *   - Run continuously even while the player walks away from the door.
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

/** Computes total duration in seconds for a branch in `timeline`. */
function computeTimelineDuration(
  timeline: readonly StoryTimelineLine[],
  knockSucceeded: boolean
): number {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';
  let maxEnd = 0;
  for (const line of timeline) {
    if ((line.branch === 'shared' || line.branch === branch) && line.endSec > maxEnd) {
      maxEnd = line.endSec;
    }
  }
  return maxEnd;
}

/** Finds the active timed line at `elapsedSec` inside `timeline`. */
function findActiveLine(
  timeline: readonly StoryTimelineLine[],
  elapsedSec: number,
  knockSucceeded: boolean,
  playerName: string
): StoryTimelineLine | null {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';
  for (const line of timeline) {
    if (line.branch !== 'shared' && line.branch !== branch) continue;
    if (elapsedSec >= line.startSec && elapsedSec < line.endSec) {
      return { ...line, text: formatLineForPlayer(line.text, playerName) };
    }
  }
  return null;
}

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
 * Runs Leo's bench wait, room entry, dynamic or fallback interrogation timeline,
 * glass knock window, and exit back to the Hall bench.
 *
 * @param started - True once Hall Alibi Prep has finished.
 * @param playerName - Active Suspect 1 display name.
 * @param customTimeline - Dynamically generated 10–12 line script (or `null` for default).
 * @param isGeneratingScript - True while waiting for `POST /api/alibi/generate-script`.
 * @returns Live eavesdrop state, animation progress values, penalties, and handlers.
 */
export function useEavesdropScene(
  started: boolean,
  playerName: string,
  customTimeline: StoryTimelineLine[] | null = null,
  isGeneratingScript = false
): EavesdropSceneController {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [phase, setPhase] = useState<EavesdropPhase>('waiting');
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

  const knockSfxTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const unlockNoticeTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<EavesdropPhase>('waiting');
  const knockUsedRef = useRef(false);
  const knockSucceededRef = useRef(false);
  const elapsedRef = useRef(0);
  const timelineRef = useRef<readonly StoryTimelineLine[]>(activeTimeline);
  const generatingRef = useRef(isGeneratingScript);

  phaseRef.current = phase;
  knockUsedRef.current = knockUsed;
  knockSucceededRef.current = knockSucceeded;
  elapsedRef.current = elapsedSec;
  timelineRef.current = activeTimeline;
  generatingRef.current = isGeneratingScript;

  useEffect(() => {
    return () => {
      if (knockSfxTimerRef.current !== null) window.clearTimeout(knockSfxTimerRef.current);
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (unlockNoticeTimerRef.current !== null) window.clearTimeout(unlockNoticeTimerRef.current);
    };
  }, []);

  // Kick off Leo walking from the bench into the Interrogation Room once Alibi Prep finishes.
  useEffect(() => {
    if (started && phase === 'waiting') {
      logCall('useEavesdropScene.beginLeoEntry', {});
      setPhase('rohan-entering');
    }
  }, [started, phase]);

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

  // Main continuous timeline timer (runs regardless of player distance to door).
  useEffect(() => {
    if (phase !== 'running') return;

    const startedAt = Date.now() - elapsedRef.current * 1000;
    const interval = window.setInterval(() => {
      const nextSec = (Date.now() - startedAt) / 1000;
      const maxSec = computeTimelineDuration(timelineRef.current, knockSucceededRef.current);
      if (nextSec >= maxSec) {
        setElapsedSec(maxSec);
        setPhase('rohan-exiting');
        window.clearInterval(interval);
        return;
      }
      setElapsedSec(nextSec);
    }, 100);

    return () => window.clearInterval(interval);
  }, [phase]);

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

  const activeTimelineLine = useMemo(
    () =>
      phase === 'running'
        ? findActiveLine(activeTimeline, elapsedSec, knockSucceeded, playerName)
        : null,
    [activeTimeline, phase, elapsedSec, knockSucceeded, playerName]
  );

  const isKnockWindowOpen = Boolean(
    phase === 'running' && activeTimelineLine?.isKnockWindow && !knockUsed
  );

  const triggerKnock = useCallback(() => {
    if (phaseRef.current !== 'running' || knockUsedRef.current) return;

    const currentStory = findActiveLine(
      timelineRef.current,
      elapsedRef.current,
      knockSucceededRef.current,
      playerName
    );
    const inWindow = Boolean(currentStory?.isKnockWindow);
    logCall('useEavesdropScene.triggerKnock', {
      elapsedSec: Number(elapsedRef.current.toFixed(1)),
      inWindow,
    });

    playDoorKnockSound();
    setKnockUsed(true);
    setShowKnockSfx(true);

    if (knockSfxTimerRef.current !== null) {
      window.clearTimeout(knockSfxTimerRef.current);
    }
    knockSfxTimerRef.current = window.setTimeout(() => {
      setShowKnockSfx(false);
    }, CONFIG.EAVESDROP.KNOCK_FLASH_MS);

    if (inWindow && currentStory) {
      setKnockSucceeded(true);
      // Jump straight to the first KNOCK branch line right after the key question ends.
      setElapsedSec(currentStory.endSec + 0.02);
    } else {
      setShowOutsideReaction(true);
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
      }
      reactionTimerRef.current = window.setTimeout(() => {
        setShowOutsideReaction(false);
      }, CONFIG.EAVESDROP.OUTSIDE_WINDOW_REACTION_MS);
    }
  }, [playerName]);

  const resetScene = useCallback(() => {
    logCall('useEavesdropScene.resetScene', {});
    if (knockSfxTimerRef.current !== null) window.clearTimeout(knockSfxTimerRef.current);
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    if (unlockNoticeTimerRef.current !== null) window.clearTimeout(unlockNoticeTimerRef.current);
    setElapsedSec(0);
    setPhase('waiting');
    setKnockUsed(false);
    setKnockSucceeded(false);
    setShowKnockSfx(false);
    setShowOutsideReaction(false);
    setRohanEnterProgress(0);
    setRohanExitProgress(0);
    setUnlockNoticeVisible(false);
  }, []);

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
