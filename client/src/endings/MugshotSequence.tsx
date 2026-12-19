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

import { useEffect, useMemo, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';
import { downloadMugshotPng, formatPlacardDate } from './endingExport.js';
import { playShutterSound } from './shutterAudio.js';
import { TruthPanelContent } from './TruthPanelContent.js';

interface MugshotSequenceProps {
  playerName: string;
  closingLine: string;
  roundsSurvived: number;
  contradictions: ContradictionRecord[];
  revealedEvidence: EvidenceId[];
  knockUsed: boolean;
  knockSucceeded: boolean;
  portraitDataUrl?: string | null;
  isWaitingForPortrait?: boolean;
  onPlayAgain: () => void;
}

type MugshotStage = 'mugshot' | 'flash' | 'truth';

const FULL_HEIGHT_MARKS = [190, 180, 170, 160, 150, 140, 130, 120, 110, 100, 90];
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
  const [stage, setStage] = useState<MugshotStage>('mugshot');
  const dateStr = useMemo(() => formatPlacardDate(), []);
  const caseCode = CONFIG.ENDINGS.CASE_PLACARD_CODE;

  logCall('MugshotSequence.render', {
    stage,
    playerName,
    hasPortrait: Boolean(portraitDataUrl),
    isWaitingForPortrait,
  });

  useEffect(() => {
    if (isWaitingForPortrait) {
      return;
    }

    const flashTimer = window.setTimeout(() => {
      playShutterSound();
      setStage('flash');
    }, CONFIG.ENDINGS.MUGSHOT_HOLD_MS);

    const truthTimer = window.setTimeout(() => {
      setStage('truth');
    }, CONFIG.ENDINGS.MUGSHOT_HOLD_MS + CONFIG.ENDINGS.FLASH_DURATION_MS);

    return () => {
      window.clearTimeout(flashTimer);
      window.clearTimeout(truthTimer);
    };
  }, [isWaitingForPortrait]);

  const handleDownload = () => {
    void downloadMugshotPng({ playerName, dateStr, caseCode, portraitDataUrl });
  };

  if (stage === 'mugshot') {
    return (
      <div className="ending-mugshot-full" role="dialog" aria-label="Mugshot booking wall">
        <div className="mugshot-ruler-layer" aria-hidden="true">
          {FULL_HEIGHT_MARKS.map((mark) => (
            <div key={mark} className="mugshot-ruler-row">
              <span className="mugshot-ruler-num left">{mark}</span>
              <span className="mugshot-ruler-line" />
              <span className="mugshot-ruler-num right">{mark}</span>
            </div>
          ))}
        </div>

        <div className="mugshot-center-stack">
          <MugshotPortraitFrame
            portraitDataUrl={portraitDataUrl}
            isWaiting={isWaitingForPortrait}
          />
          <div className="mugshot-placard">
            <div className="mugshot-placard-dept">{CONFIG.ENDINGS.PLACARD_DEPARTMENT}</div>
            <div className="mugshot-placard-name">{playerName.toUpperCase()}</div>
            <div className="mugshot-placard-meta">
              {caseCode} · {dateStr}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'flash') {
    return (
      <div className="ending-flash-screen" role="alert" aria-label="Camera flash click">
        <div className="flash-ruler-layer" aria-hidden="true">
          {FULL_HEIGHT_MARKS.map((mark) => (
            <div key={mark} className="flash-ruler-line" />
          ))}
        </div>
        <div className="flash-ghost-frame" aria-hidden="true">
          <div className="flash-ghost-portrait" />
          <div className="flash-ghost-placard" />
        </div>
        <div className="flash-click-text">* C L I C K *</div>
      </div>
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
              portraitDataUrl={portraitDataUrl}
              isWaiting={isWaitingForPortrait}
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
