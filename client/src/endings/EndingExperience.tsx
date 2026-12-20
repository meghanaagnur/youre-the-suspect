/**
 * Unified Ending Router (`client/src/endings/EndingExperience.tsx`)
 *
 * Feature:
 *   Routes finished interrogations to either the ARRESTED cinematic sequence
 *   (Mugshot Wall -> `* C L I C K *` Flash -> Truth Reveal) or the WALK FREE
 *   broadsheet ending (`LE COURRIER DE PARIS` -> Truth Reveal).
 *
 * Use cases:
 *   - Mounted full-screen by `StationExperience` when `gameState.screen === 'verdict'`.
 *   - Pass transcript contradictions and revealed evidence so `THE CLUE THAT CRACKED YOU`
 *     dynamically highlights the strongest contradiction or closest piece of evidence.
 */

import { CONFIG } from '../../../shared/config.js';
import type { GameState } from '../../../shared/types.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { logCall } from '../utils/logger.js';
import { MugshotSequence } from './MugshotSequence.js';
import { NewspaperEnding } from './NewspaperEnding.js';

interface EndingExperienceProps {
  gameState: GameState;
  playerSpec: CharacterSpec;
  knockUsed: boolean;
  knockSucceeded: boolean;
  mugshotPortraitUrl?: string | null;
  isWaitingForPortrait?: boolean;
  onPlayAgain: () => void;
}

/**
 * Selects and renders the matching ARRESTED or WALK FREE ending sequence.
 * Never passes mugshot portrait data to the `WALK FREE` newspaper ending.
 *
 * @param props - Final `GameState`, player `CharacterSpec`, knock flags, and replay handler.
 * @returns `MugshotSequence` (`>= 70`) or `NewspaperEnding` (`< 70`).
 */
export function EndingExperience({
  gameState,
  playerSpec,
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
    0,
    Math.min(CONFIG.GAME_RULES.TOTAL_ROUNDS, gameState.roundsAnswered)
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
        playerSpec={playerSpec}
        closingLine={closingLine}
        roundsSurvived={roundsSurvived}
        contradictions={gameState.contradictions}
        revealedEvidence={gameState.revealedEvidence}
        transcript={gameState.transcript}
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
      playerName={gameState.suspects.suspect1}
      closingLine={closingLine}
      suspicion={gameState.suspicion}
      roundsSurvived={roundsSurvived}
      contradictions={gameState.contradictions}
      revealedEvidence={gameState.revealedEvidence}
      transcript={gameState.transcript}
      knockUsed={knockUsed}
      knockSucceeded={knockSucceeded}
      onPlayAgain={onPlayAgain}
    />
  );
}
