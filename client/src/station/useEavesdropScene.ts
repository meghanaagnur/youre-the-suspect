/**
 * Eavesdrop & Knock Timeline Hook (`client/src/station/useEavesdropScene.ts`)
 *
 * Feature:
 *   Drives Rohan's scripted Room 01 interrogation timeline continuously in the
 *   background (even when the player walks away), handles the single-use knock
 *   mechanic and 6-second knock window, tracks Rohan exiting Room 01, and
 *   prepares `priorStatements` for handing off into Room 02.
 *
 * Use cases:
 *   - Advance alternating Inspector/Rohan dialogue lines strictly from `client/src/story/case.ts`.
 *   - Branch smoothly between `no-knock` (`9:30` contradiction) and `knock` (safe clarification).
 *   - Unlock Room 02 and trigger `"Your turn. Press [E] to enter."` once Rohan exits.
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
export type EavesdropPhase = 'running' | 'rohan-exiting' | 'unlocked';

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
  rohanExitProgress: number;
  unlockNoticeVisible: boolean;
  priorStatements: AnalystStatementItem[];
  triggerKnock: () => void;
  resetScene: () => void;
}

/**
 * Runs Rohan's scripted Room 01 interrogation and knock state machine.
 *
 * @returns Live eavesdrop state, Rohan exit progress, and `triggerKnock` / `resetScene` actions.
 */
export function useEavesdropScene(): EavesdropSceneController {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [phase, setPhase] = useState<EavesdropPhase>('running');
  const [knockUsed, setKnockUsed] = useState(false);
  const [knockSucceeded, setKnockSucceeded] = useState(false);
  const [showKnockSfx, setShowKnockSfx] = useState(false);
  const [showOutsideReaction, setShowOutsideReaction] = useState(false);
  const [rohanExitProgress, setRohanExitProgress] = useState(0);
  const [unlockNoticeVisible, setUnlockNoticeVisible] = useState(false);

  const knockSfxTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const unlockNoticeTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<EavesdropPhase>('running');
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
    () => (phase === 'running' ? getActiveStoryLine(elapsedSec, knockSucceeded) : null),
    [phase, elapsedSec, knockSucceeded]
  );

  const isKnockWindowOpen = Boolean(
    phase === 'running' && activeTimelineLine?.isKnockWindow && !knockUsed
  );

  const triggerKnock = useCallback(() => {
    if (phaseRef.current !== 'running' || knockUsedRef.current) {
      return;
    }

    const currentStory = getActiveStoryLine(elapsedRef.current, knockSucceededRef.current);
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
      // Valid knock: switch Rohan onto the safe branch and jump right into the reaction line.
      setKnockSucceeded(true);
      setElapsedSec(46.01);
    } else {
      // Outside window: play reaction briefly and still charge +5 suspicion cost.
      setShowOutsideReaction(true);
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
      }
      reactionTimerRef.current = window.setTimeout(() => {
        setShowOutsideReaction(false);
      }, CONFIG.EAVESDROP.OUTSIDE_WINDOW_REACTION_MS);
    }
  }, []);

  const resetScene = useCallback(() => {
    logCall('useEavesdropScene.resetScene', {});
    if (knockSfxTimerRef.current !== null) window.clearTimeout(knockSfxTimerRef.current);
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    if (unlockNoticeTimerRef.current !== null) window.clearTimeout(unlockNoticeTimerRef.current);
    setElapsedSec(0);
    setPhase('running');
    setKnockUsed(false);
    setKnockSucceeded(false);
    setShowKnockSfx(false);
    setShowOutsideReaction(false);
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
    () => buildPriorStatements(knockSucceeded),
    [knockSucceeded]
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
    rohanExitProgress,
    unlockNoticeVisible,
    priorStatements,
    triggerKnock,
    resetScene,
  };
}
