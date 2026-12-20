/**
 * WALK FREE Ending Wrapper (`client/src/endings/NewspaperEnding.tsx`)
 *
 * Feature:
 *   Renders the single zero-scroll `FinalCaseScreen` in `walk-free` mode, showcasing
 *   the tilted `SUSPECTS FREED` newspaper clipping on the left and the heist truth +
 *   red/grey evidence pins on the right, with PNG front-page download support.
 *
 * Use cases:
 *   - Deliver low-suspicion (`< 70`) endings cleanly with zero scrollbars at 1280×720 and 1920×1080.
 */

import { useMemo } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId, TranscriptEntry } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';
import { downloadNewspaperPng, formatNewspaperDate } from './endingExport.js';
import { FinalCaseScreen } from './FinalCaseScreen.js';

interface NewspaperEndingProps {
  playerName: string;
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
 * Renders the unified `FinalCaseScreen` for the `WALK FREE` outcome.
 *
 * @param props - Player name, closing line, suspicion, contradictions, evidence, and replay handler.
 * @returns Single zero-scroll Walk-Free final case-file JSX.
 */
export function NewspaperEnding({
  playerName,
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
  const contradictionsCount = contradictions.length;

  logCall('NewspaperEnding.render', { suspicion, contradictionsCount });

  const knockSummary = knockSucceeded
    ? 'A knock on the glass changed one answer.'
    : knockUsed
      ? 'A knock on the glass was heard by the Inspector.'
      : 'No knock was heard on the observation glass.';

  const handleDownload = () => {
    downloadNewspaperPng({
      dateLine,
      closingLine,
      suspicion,
      contradictionsCount,
      knockSummary,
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
      downloadLabel="Download front page"
      onDownload={handleDownload}
      onPlayAgain={onPlayAgain}
    />
  );
}
