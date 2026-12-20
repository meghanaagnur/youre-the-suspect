/**
 * WALK FREE Ending Wrapper (`client/src/endings/NewspaperEnding.tsx`)
 *
 * Feature:
 *   Captures the real 3D halftone `PRÉFECTURE DE POLICE` press photo of the player's
 *   customized suspect leaving alongside 3D Leo and renders the unified zero-scroll
 *   `FinalCaseScreen` in `walk-free` mode (`5b · Walk free final screen`).
 *
 * Use cases:
 *   - Deliver low-suspicion (`< 70`) endings cleanly with zero scrollbars at 1280×720 and 1920×1080.
 *   - Download the `LE COURRIER DE PARIS` broadsheet PNG containing the real 3D press photo.
 */

import { useMemo } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId, TranscriptEntry } from '../../../shared/types.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { logCall } from '../utils/logger.js';
import { captureWalkFreePressPhoto } from './capturePressPhoto.js';
import { downloadNewspaperPng, formatNewspaperDate } from './endingExport.js';
import { FinalCaseScreen } from './FinalCaseScreen.js';

interface NewspaperEndingProps {
  playerName: string;
  playerSpec: CharacterSpec;
  closingLine: string;
  suspicion: number;
  roundsSurvived: number;
  contradictions: ContradictionRecord[];
  revealedEvidence: EvidenceId[];
  transcript?: TranscriptEntry[];
  knockUsed: boolean;
  knockSucceeded: boolean;
  leoVouched?: boolean;
  onPlayAgain: () => void;
}

/**
 * Renders the unified `FinalCaseScreen` for the `WALK FREE` outcome with a live 3D press photo.
 *
 * @param props - Player metadata, `CharacterSpec`, closing line, stats, evidence, and replay handler.
 * @returns Single zero-scroll Walk-Free final case-file JSX.
 */
export function NewspaperEnding({
  playerName,
  playerSpec,
  closingLine,
  suspicion,
  roundsSurvived,
  contradictions,
  revealedEvidence,
  transcript = [],
  knockUsed,
  knockSucceeded,
  leoVouched,
  onPlayAgain,
}: NewspaperEndingProps) {
  const dateLine = useMemo(() => formatNewspaperDate(), []);
  const pressPhotoUrl = useMemo(() => captureWalkFreePressPhoto(playerSpec), [playerSpec]);
  const contradictionsCount = contradictions.length;

  logCall('NewspaperEnding.render', {
    suspicion,
    contradictionsCount,
    hasPressPhoto: Boolean(pressPhotoUrl),
  });

  const knockSummary = knockSucceeded
    ? 'A knock on the glass changed one answer.'
    : knockUsed
      ? 'A knock on the glass was heard by the Inspector.'
      : 'No knock was heard on the observation glass.';

  const handleDownload = () => {
    void downloadNewspaperPng({
      playerName,
      dateLine,
      closingLine,
      suspicion,
      contradictionsCount,
      knockSummary,
      pressPhotoDataUrl: pressPhotoUrl,
    });
  };

  return (
    <FinalCaseScreen
      variant="walk-free"
      playerName={playerName}
      closingLine={closingLine}
      suspicion={suspicion}
      roundsAnswered={roundsSurvived}
      totalRounds={CONFIG.GAME_RULES.TOTAL_ROUNDS}
      contradictions={contradictions}
      revealedEvidence={revealedEvidence}
      transcript={transcript}
      knockUsed={knockUsed}
      knockSucceeded={knockSucceeded}
      leoVouched={leoVouched}
      pressPhotoUrl={pressPhotoUrl}
      downloadLabel="Download front page"
      onDownload={handleDownload}
      onPlayAgain={onPlayAgain}
    />
  );
}
