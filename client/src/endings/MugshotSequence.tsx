/**
 * ARRESTED Ending Sequence (`client/src/endings/MugshotSequence.tsx`)
 *
 * Feature:
 *   Streamlined three-stage arrest ending:
 *   1. `booking`: live 3D booking room animation capturing chest-up `leftProfile | front | rightProfile`
 *      with the 3D placard physically held in the suspect's hands.
 *   2. `sheet`: fast seamless slide-together (`~0.65 s`) into ONE continuous height-chart sheet.
 *   3. `final`: single zero-scroll closed case-file screen with Download Mugshot (`1920×1080` PNG)
 *      and Play Again.
 *
 * Use cases:
 *   - Deliver high-suspicion (`>= 70`) endings cleanly with zero scrollbars at 1280×720 and 1920×1080.
 */

import { useMemo, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId, TranscriptEntry } from '../../../shared/types.js';
import { BookingRoomScene } from '../booking/BookingRoomScene.js';
import type { BookingSubject, CapturedMugshotPhotos } from '../booking/bookingTypes.js';
import {
  composeLandscapeMugshotSheet,
  downloadLandscapeMugshotSheet,
} from '../booking/mugshotSheetComposer.js';
import { MugshotSheetReveal } from '../booking/MugshotSheetReveal.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { logCall } from '../utils/logger.js';
import { formatPlacardDate } from './endingExport.js';
import { FinalCaseScreen } from './FinalCaseScreen.js';

interface MugshotSequenceProps {
  playerName: string;
  playerSpec: CharacterSpec;
  closingLine: string;
  roundsSurvived: number;
  contradictions: ContradictionRecord[];
  revealedEvidence: EvidenceId[];
  transcript?: TranscriptEntry[];
  knockUsed: boolean;
  knockSucceeded: boolean;
  leoVouched?: boolean;
  portraitDataUrl?: string | null;
  isWaitingForPortrait?: boolean;
  onPlayAgain: () => void;
}

type MugshotStage = 'booking' | 'sheet' | 'final';

/**
 * Orchestrates the Arrested ending: 3D booking room -> seamless 1-sheet slide -> final screen.
 *
 * @param props - Player info, closing line, stats, contradictions, evidence, transcript, and replay handler.
 * @returns Active ending stage JSX.
 */
export function MugshotSequence({
  playerName,
  playerSpec,
  closingLine,
  roundsSurvived,
  contradictions,
  revealedEvidence,
  transcript = [],
  knockUsed,
  knockSucceeded,
  leoVouched,
  onPlayAgain,
}: MugshotSequenceProps) {
  const [stage, setStage] = useState<MugshotStage>('booking');
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedMugshotPhotos | null>(null);
  const [sheetDataUrl, setSheetDataUrl] = useState<string | null>(null);
  const dateStr = useMemo(() => formatPlacardDate(), []);
  const caseCode = CONFIG.ENDINGS.CASE_PLACARD_CODE;

  const subject: BookingSubject = useMemo(
    () => ({ spec: playerSpec, name: playerName, caseCode, dateStr }),
    [playerSpec, playerName, caseCode, dateStr]
  );

  logCall('MugshotSequence.render', {
    stage,
    playerName,
    hasCapturedPhotos: Boolean(capturedPhotos),
    hasSheet: Boolean(sheetDataUrl),
  });

  const handleDownload = () => {
    if (capturedPhotos) {
      void downloadLandscapeMugshotSheet(subject, capturedPhotos);
    }
  };

  if (stage === 'booking') {
    return (
      <BookingRoomScene
        subject={subject}
        onComplete={(photos) => {
          setCapturedPhotos(photos);
          void composeLandscapeMugshotSheet(subject, photos).then(setSheetDataUrl);
          setStage('sheet');
        }}
      />
    );
  }

  if (stage === 'sheet' && capturedPhotos) {
    return (
      <MugshotSheetReveal
        subject={subject}
        photos={capturedPhotos}
        onContinue={() => setStage('final')}
      />
    );
  }

  return (
    <FinalCaseScreen
      variant="arrested"
      playerName={playerName}
      closingLine={closingLine}
      roundsAnswered={roundsSurvived}
      totalRounds={CONFIG.GAME_RULES.TOTAL_ROUNDS}
      contradictions={contradictions}
      revealedEvidence={revealedEvidence}
      transcript={transcript}
      knockUsed={knockUsed}
      knockSucceeded={knockSucceeded}
      leoVouched={leoVouched}
      sheetDataUrl={sheetDataUrl}
      capturedPhotos={capturedPhotos}
      downloadLabel="Download mugshot"
      onDownload={handleDownload}
      onPlayAgain={onPlayAgain}
    />
  );
}
