/**
 * Eavesdrop & Knock Timeline Hook (`client/src/station/useEavesdropScene.ts`)
 *
 * Feature:
 *   Drives Rohan's full station lifecycle:
 *     `waiting` (seated on bench during Alibi Prep)
 *     -> `rohan-entering` (walking to Door 01)
 *     -> `running` (scripted Room 01 interrogation timeline + knock window)
 *     -> `rohan-exiting` (walking out of Room 01 toward the Waiting Area)
 *     -> `unlocked` (Room 02 unlocked, `"Your turn. Press [E] to enter."`).
 *
 * Use cases:
 *   - Keep Rohan's Room 01 timer paused until the Waiting Room Alibi Prep finishes.
 *   - Run the alternating Inspector/Rohan dialogue continuously even when player walks away.
 *   - Personalize `[player]` inside Rohan's chai-stall claim and pass `priorStatements`
 *     into Room 02.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { AnalystStatementItem } from '../../../shared/types.js';
import {
  buildPriorStatements,
  getActiveStoryLine,
  getBranchDurationSec,
  STORY_CASE,
  type StorySpeaker,
} from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { playDoorKnockSound } from './knockAudio.js';

/** Lifecycle phase of Rohan's scripted Room 01 scene. */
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
  knockSuspicionPenalty: number;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  unlockNoticeVisible: boolean;
  priorStatements: AnalystStatementItem[];
  triggerKnock: () => void;
  resetScene: () => void;
}

/**
 * Runs Rohan's bench wait, Room 01 entry, scripted eavesdrop + knock timeline,
 * and Room 01 exit animation.
 *
 * @param started - True once Waiting Room Alibi Prep has finished.
 * @param playerName - Active Suspect 1 name used for `[player]` line substitution.
 * @returns Live eavesdrop state, animation progress values, and action handlers.
 */
export function useEavesdropScene(
  started: boolean,
  playerName: string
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

  const knockSfxTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const unlockNoticeTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<EavesdropPhase>('waiting');
  const knockUsedRef = useRef(false);
  const knockSucceededRef = useRef(false);
  const elapsedRef = useRef(0);

  phaseRef.current = phase;
  knockUsedRef.current = knockUsed;
  knockSucceededRef.current = knockSucceeded;
  elapsedRef.current = elapsedSec;

  useEffect(() => {
    return () => {
      if (knockSfxTimerRef.current !== null) window.clearTimeout(knockSfxTimerRef.current);
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (unlockNoticeTimerRef.current !== null) window.clearTimeout(unlockNoticeTimerRef.current);
    };
  }, []);

  // Kick off Rohan walking from bench into Room 01 as soon as Alibi Prep finishes.
  useEffect(() => {
    if (started && phase === 'waiting') {
      logCall('useEavesdropScene.beginRohanEntry', {});
      setPhase('rohan-entering');
    }
  }, [started, phase]);

  // Animate Rohan walking from Waiting Area bench to Door 01.
  useEffect(() => {
    if (phase !== 'rohan-entering') {
      return;
    }

    const startTime = Date.now();
    const duration = CONFIG.ALIBI_PREP.ROHAN_WALK_IN_DURATION_MS;
    const interval = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startTime) / duration);
      setRohanEnterProgress(progress);
      if (progress >= 1) {
        window.clearInterval(interval);
        setElapsedSec(0);
        setPhase('running');
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [phase]);

  // Main continuous timeline timer (runs regardless of player distance to Door 01).
  useEffect(() => {
    if (phase !== 'running') {
      return;
    }

    const startedAt = Date.now() - elapsedRef.current * 1000;
    const interval = window.setInterval(() => {
      const nextSec = (Date.now() - startedAt) / 1000;
      const maxSec = getBranchDurationSec(knockSucceededRef.current);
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

  // Animate Rohan NPC walking out of Room 01 toward the Waiting Area.
  useEffect(() => {
    if (phase !== 'rohan-exiting') {
      return;
    }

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
        ? getActiveStoryLine(elapsedSec, knockSucceeded, playerName)
        : null,
    [phase, elapsedSec, knockSucceeded, playerName]
  );

  const isKnockWindowOpen = Boolean(
    phase === 'running' && activeTimelineLine?.isKnockWindow && !knockUsed
  );

  const triggerKnock = useCallback(() => {
    if (phaseRef.current !== 'running' || knockUsedRef.current) {
      return;
    }

    const currentStory = getActiveStoryLine(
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

    if (inWindow) {
      setKnockSucceeded(true);
      setElapsedSec(46.01);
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

  /**
   * Adapts subtitle display wording to Station V2's single-room glass-wall layout
   * without modifying the immutable `/story/case.ts` story data file.
   */
  const adaptLineForGlassLayout = (text: string): string =>
    text
      .replace(/at the door\?/gi, 'at the glass?')
      .replace(/Send your friend into Room 02\./gi, 'Send your friend in.');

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
        text: adaptLineForGlassLayout(STORY_CASE.knockReactionLine.text),
        isKnockWindow: false,
      };
    }
    if (!activeTimelineLine) {
      return null;
    }
    return {
      speaker: activeTimelineLine.speaker,
      text: adaptLineForGlassLayout(activeTimelineLine.text),
      isKnockWindow: Boolean(activeTimelineLine.isKnockWindow && !knockUsed),
    };
  }, [showKnockSfx, showOutsideReaction, activeTimelineLine, knockUsed]);

  const priorStatements = useMemo(
    () => buildPriorStatements(knockSucceeded, playerName),
    [knockSucceeded, playerName]
  );

  const knockSuspicionPenalty = knockUsed ? CONFIG.EAVESDROP.KNOCK_SUSPICION_COST : 0;

  return {
    phase,
    elapsedSec,
    currentLine,
    isKnockWindowOpen,
    knockUsed,
    knockSucceeded,
    knockSuspicionPenalty,
    rohanEnterProgress,
    rohanExitProgress,
    unlockNoticeVisible,
    priorStatements,
    triggerKnock,
    resetScene,
  };
}
