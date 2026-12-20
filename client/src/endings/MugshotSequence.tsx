/**
 * ARRESTED Ending Sequence (`client/src/endings/MugshotSequence.tsx`)
 *
 * Feature:
 *   Complete four-stage cinematic arrest ending:
 *   1. `booking`: live 3D booking room animation capturing `leftProfile | front | rightProfile`.
 *   2. `sheet`: 3-second landscape mugshot sheet slide-together reveal with subtle push-in.
 *   3. `booked` (Step 1): zero-scroll `ARRESTED` stamp, newspaper headline, medium landscape
 *      mugshot sheet, Moreau's closing quote, slim 3-stat row (`rounds answered`), and
 *      `"What really happened →"` button.
 *   4. `truth` (Step 2): shared zero-scroll `"THE TRUTH"` screen with 5-line timeline,
 *      side-by-side `"YOU SAID"` vs `"EVIDENCE E1"` cards, Leo's fate, `"Download mugshot"`
 *      (`1920×1080` landscape PNG), and `"Play again"`.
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
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { formatPlacardDate } from './endingExport.js';
import { TruthPanelContent } from './TruthPanelContent.js';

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
  portraitDataUrl?: string | null;
  isWaitingForPortrait?: boolean;
  onPlayAgain: () => void;
}

type MugshotStage = 'booking' | 'sheet' | 'booked' | 'truth';

/**
 * Orchestrates the Arrested ending: 3D booking room -> 3 s sheet reveal -> Step 1 BOOKED -> Step 2 THE TRUTH.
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
        onContinue={() => setStage('booked')}
      />
    );
  }

  if (stage === 'truth') {
    return (
      <TruthPanelContent
        variant="arrested"
        playerName={playerName}
        closingLine={closingLine}
        roundsSurvived={roundsSurvived}
        totalRounds={CONFIG.GAME_RULES.TOTAL_ROUNDS}
        contradictions={contradictions}
        revealedEvidence={revealedEvidence}
        transcript={transcript}
        knockSucceeded={knockSucceeded}
        knockUsed={knockUsed}
        downloadLabel="Download mugshot"
        onDownload={handleDownload}
        onBack={() => setStage('booked')}
        onPlayAgain={onPlayAgain}
      />
    );
  }

  // Step 1: "BOOKED" (fits cleanly at 1280×720 and 1920×1080 with zero scrolling)
  return (
    <div className="booked-step-screen ending-slide-in" role="dialog" aria-label="Suspect booked">
      <div className="booked-step-container">
        <div className="booked-header-group">
          <div className="ending-stamp-arrested booked-stamp">ARRESTED</div>
          <div className="booked-headline">
            {CONFIG.ENDINGS.NEWSPAPER_NAME} · {CONFIG.ENDINGS.NEWSPAPER_ARREST_HEADLINE}
          </div>
        </div>

        <div className="booked-sheet-frame">
          {sheetDataUrl ? (
            <img
              src={sheetDataUrl}
              alt={`${playerName} landscape booking mugshot sheet`}
              className="booked-sheet-img"
            />
          ) : capturedPhotos ? (
            <div className="mugshot-sheet-triptych compact-inline">
              <div className="mugshot-sheet-panel">
                <img src={capturedPhotos.leftProfile} alt="Left profile" />
                <div className="mugshot-sheet-caption">PROFIL G.</div>
              </div>
              <div className="mugshot-sheet-panel">
                <img src={capturedPhotos.front} alt="Front" />
                <div className="mugshot-sheet-caption">FACE</div>
              </div>
              <div className="mugshot-sheet-panel">
                <img src={capturedPhotos.rightProfile} alt="Right profile" />
                <div className="mugshot-sheet-caption">PROFIL D.</div>
              </div>
            </div>
          ) : null}
        </div>

        <p className="booked-closing-quote">
          &ldquo;{closingLine}&rdquo; <span>— {STORY_CASE.inspectorName}</span>
        </p>

        <div className="booked-slim-stats">
          <div className="booked-stat-pill">
            <strong>
              {roundsSurvived} / {CONFIG.GAME_RULES.TOTAL_ROUNDS}
            </strong>
            <span>rounds answered</span>
          </div>
          <div className="booked-stat-pill red">
            <strong>{contradictions.length}</strong>
            <span>{contradictions.length === 1 ? 'contradiction caught' : 'contradictions caught'}</span>
          </div>
          <div className="booked-stat-pill amber">
            <strong>{knockUsed ? 1 : 0} / 1</strong>
            <span>knock used</span>
          </div>
        </div>

        <div className="booked-action-row">
          <button
            type="button"
            className="ending-btn-amber booked-next-btn"
            onClick={() => setStage('truth')}
          >
            What really happened →
          </button>
        </div>
      </div>
    </div>
  );
}
