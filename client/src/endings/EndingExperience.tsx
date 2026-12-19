/**
 * Unified Ending Router (`client/src/endings/EndingExperience.tsx`)
 *
 * Feature:
 *   Routes finished Checkpoint 3B interrogations to either the ARRESTED cinematic
 *   sequence (Mugshot Wall -> `* C L I C K *` Flash -> Truth Reveal) or the WALK FREE
 *   broadsheet ending (`THE PETH TIMES` -> Truth Reveal).
 *
 * Use cases:
 *   - Mounted full-screen by `StationExperience` when `gameState.screen === 'verdict'`.
 *   - Compute rounds survived and knock flags cleanly from `GameState` and eavesdrop state.
 */

import { CONFIG } from '../../../shared/config.js';
import type { GameState } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';
import { MugshotSequence } from './MugshotSequence.js';
import { NewspaperEnding } from './NewspaperEnding.js';

interface EndingExperienceProps {
  gameState: GameState;
  knockUsed: boolean;
  knockSucceeded: boolean;
  mugshotPortraitUrl?: string | null;
  isWaitingForPortrait?: boolean;
  onPlayAgain: () => void;
}

/**
 * Selects and renders the matching Checkpoint 3B/5 ending sequence.
 * Never passes mugshot portrait data to the `WALK FREE` newspaper ending.
 *
 * @param props - Final `GameState`, eavesdrop knock flags, optional mugshot portrait, and replay handler.
 * @returns `MugshotSequence` (`>= 70`) or `NewspaperEnding` (`< 70`).
 */
export function EndingExperience({
  gameState,
  knockUsed,
  knockSucceeded,
  mugshotPortraitUrl = null,
  isWaitingForPortrait = false,
  onPlayAgain,
}: EndingExperienceProps) {
  const isArrested = gameState.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD;
  const fallbackLine = isArrested
    ? CONFIG.ENDINGS.FALLBACK_ARREST_LINE
    : CONFIG.ENDINGS.FALLBACK_RELEASE_LINE;
  const closingLine = gameState.closingLine?.trim() || fallbackLine;
  const roundsSurvived = Math.max(
    1,
    Math.min(CONFIG.GAME_RULES.TOTAL_ROUNDS, gameState.round)
  );
  const contradictionsCount = gameState.contradictions.length;

  logCall('EndingExperience.render', {
    isArrested,
    suspicion: gameState.suspicion,
    roundsSurvived,
    contradictionsCount,
    knockUsed,
    knockSucceeded,
  });

  if (isArrested) {
    return (
      <MugshotSequence
        playerName={gameState.suspects.suspect1}
        closingLine={closingLine}
        roundsSurvived={roundsSurvived}
        contradictionsCount={contradictionsCount}
        knockUsed={knockUsed}
        knockSucceeded={knockSucceeded}
        portraitDataUrl={mugshotPortraitUrl}
        isWaitingForPortrait={isWaitingForPortrait}
        onPlayAgain={onPlayAgain}
      />
    );
  }

  return (
    <NewspaperEnding
      closingLine={closingLine}
      suspicion={gameState.suspicion}
      roundsSurvived={roundsSurvived}
      contradictionsCount={contradictionsCount}
      knockUsed={knockUsed}
      knockSucceeded={knockSucceeded}
      onPlayAgain={onPlayAgain}
    />
  );
}
