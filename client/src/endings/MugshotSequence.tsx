/**
 * ARRESTED Mugshot -> Flash -> Truth Sequence (`client/src/endings/MugshotSequence.tsx`)
 *
 * Feature:
 *   Three-stage cinematic arrest ending matching the user's design mockups:
 *   1. Full-screen mugshot wall with height chart and booking placard (2s hold).
 *   2. Bright white camera flash frame with `* C L I C K *` and shutter audio.
 *   3. Slide-in split screen showing the framed mugshot alongside `THE TRUTH`.
 *
 * Use cases:
 *   - Deliver high-suspicion (`>= 70`) endings with noir visual impact.
 *   - Export the booking mugshot wall as a downloadable PNG.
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

type MugshotStage = 'booking' | 'sheet' | 'truth';

const CARD_HEIGHT_MARKS = [190, 180, 170, 160, 150, 140, 130, 120, 110, 100, 90, 80];

/**
 * Renders either the real/3D-fallback mugshot portrait or a developing placeholder
 * while waiting up to 20s for background Nano Banana generation.
 *
 * @param props - Optional portrait data URL and waiting flag.
 * @returns Portrait box JSX.
 */
function MugshotPortraitFrame({
  portraitDataUrl,
  isWaiting,
}: {
  portraitDataUrl?: string | null;
  isWaiting?: boolean;
}) {
  if (portraitDataUrl) {
    return (
      <div className="mugshot-portrait-box" aria-label="Suspect mugshot portrait">
        <img
          src={portraitDataUrl}
          alt="Suspect mugshot portrait"
          className="mugshot-portrait-img"
        />
      </div>
    );
  }

  return (
    <div className="mugshot-portrait-box" aria-label="Suspect mugshot placeholder">
      <svg
        className="mugshot-silhouette-svg"
        viewBox="0 0 240 280"
        role="img"
        aria-hidden="true"
      >
        <circle cx="120" cy="96" r="44" fill="#9a9383" opacity="0.52" />
        <path
          d="M36 280 C38 206, 74 166, 120 166 C166 166, 202 206, 204 280 Z"
          fill="#9a9383"
          opacity="0.52"
        />
      </svg>
      <span className={isWaiting ? 'mugshot-developing-text' : 'mugshot-placeholder-label'}>
        {isWaiting ? 'DEVELOPING BOOKING PHOTO...' : 'Mugshot (generated)'}
      </span>
    </div>
  );
}

/**
 * Renders the full three-stage ARRESTED ending sequence (Screen 4a -> 4b -> 4c).
 * Holds the 2s mugshot wall timer until the portrait is ready (or 20s timeout hits).
 *
 * @param props - Player name, closing accusation line, stats, portrait URL, and replay handler.
 * @returns Current stage JSX (`mugshot`, `flash`, or `truth`).
 */
export function MugshotSequence({
  playerName,
  playerSpec,
  closingLine,
  roundsSurvived,
  contradictions,
  revealedEvidence,
  knockUsed,
  knockSucceeded,
  portraitDataUrl = null,
  isWaitingForPortrait = false,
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

  const resolvedFront = capturedPhotos?.front || portraitDataUrl;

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
        onContinue={() => setStage('truth')}
      />
    );
  }

  return (
    <div className="ending-split-screen ending-slide-in" role="dialog" aria-label="Arrested and truth">
      <div className="ending-split-inner">
        <div className="ending-mugshot-card">
          <div className="mugshot-card-ruler" aria-hidden="true">
            {CARD_HEIGHT_MARKS.map((mark) => (
              <div key={mark} className="mugshot-card-ruler-row">
                <span className="mugshot-card-num">{mark}</span>
                <span className="mugshot-card-line" />
              </div>
            ))}
          </div>

          <div className="mugshot-card-center">
            <MugshotPortraitFrame
              portraitDataUrl={resolvedFront}
              isWaiting={isWaitingForPortrait && !capturedPhotos}
            />
            <div className="mugshot-card-placard">
              <div className="mugshot-placard-dept">{CONFIG.ENDINGS.PLACARD_DEPARTMENT}</div>
              <div className="mugshot-card-name">{playerName.toUpperCase()}</div>
              <div className="mugshot-placard-meta">
                {caseCode} · {dateStr}
              </div>
            </div>
          </div>
        </div>

        <TruthPanelContent
          variant="arrested"
          playerName={playerName}
          closingLine={closingLine}
          roundsSurvived={roundsSurvived}
          totalRounds={CONFIG.GAME_RULES.TOTAL_ROUNDS}
          contradictions={contradictions}
          revealedEvidence={revealedEvidence}
          knockSucceeded={knockSucceeded}
          knockUsed={knockUsed}
          downloadLabel="DOWNLOAD MUGSHOT"
          onDownload={handleDownload}
          onPlayAgain={onPlayAgain}
        />
      </div>
    </div>
  );
}
