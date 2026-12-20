/**
 * WALK FREE Newspaper Ending (`client/src/endings/NewspaperEnding.tsx`)
 *
 * Feature:
 *   Displays the tilted Parisian broadsheet `LE COURRIER DE PARIS`
 *   ("MONA LISA SWITCH: SUSPECTS WALK FREE") alongside the right-hand sidebar,
 *   then transitions to `THE TRUTH` reveal screen when the player clicks
 *   `SEE THE TRUTH` or `THE TRUTH · PAGE 2 →`.
 *
 * Use cases:
 *   - Deliver low-suspicion (`< 70`) endings matching the noir newspaper style.
 *   - Save the front page as a downloadable PNG via Canvas export.
 */

import { useMemo, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId, TranscriptEntry } from '../../../shared/types.js';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { downloadNewspaperPng, formatNewspaperDate } from './endingExport.js';
import { TruthPanelContent } from './TruthPanelContent.js';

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
  onPlayAgain: () => void;
}

/**
 * Simple noir two-silhouette Parisian streetlamp illustration for the front-page photo box.
 *
 * @returns Inline SVG streetlamp illustration JSX.
 */
function PrefectureIllustration() {
  return (
    <svg
      className="newspaper-photo-svg"
      viewBox="0 0 560 245"
      role="img"
      aria-label="Two silhouettes leaving the Préfecture de Police under a warm Paris streetlamp"
    >
      <defs>
        <radialGradient id="parisLampGlow" cx="80%" cy="40%" r="48%">
          <stop offset="0%" stopColor="#f2b33d" stopOpacity="0.6" />
          <stop offset="50%" stopColor="#f2b33d" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#1b212d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="560" height="245" fill="#1b212d" />
      <rect width="560" height="245" fill="url(#parisLampGlow)" />
      <rect x="0" y="198" width="560" height="47" fill="#11141a" />
      <rect x="444" y="42" width="10" height="196" fill="#0c0e13" />
      {/* Suspect 1 silhouette */}
      <circle cx="204" cy="86" r="22" fill="#12151c" />
      <path d="M170 228 L170 130 Q170 112 204 112 Q238 112 238 130 L238 228 Z" fill="#12151c" />
      {/* Suspect 2 silhouette */}
      <circle cx="284" cy="86" r="22" fill="#12151c" />
      <path d="M250 228 L250 130 Q250 112 284 112 Q318 112 318 130 L318 228 Z" fill="#12151c" />
    </svg>
  );
}

/**
 * Renders the `WALK FREE` newspaper front page and toggles to `THE TRUTH` view.
 *
 * @param props - Player name, closing line, suspicion, contradictions, evidence, and replay handler.
 * @returns Newspaper ending JSX.
 */
export function NewspaperEnding({
  playerName,
  closingLine,
  suspicion,
  roundsSurvived,
  contradictions,
  revealedEvidence,
  knockUsed,
  knockSucceeded,
  onPlayAgain,
}: NewspaperEndingProps) {
  const [view, setView] = useState<'frontpage' | 'truth'>('frontpage');
  const dateLine = useMemo(() => formatNewspaperDate(), []);
  const contradictionsCount = contradictions.length;

  logCall('NewspaperEnding.render', { view, suspicion, contradictionsCount });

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

  if (view === 'truth') {
    return (
      <div className="ending-split-screen ending-slide-in" role="dialog" aria-label="The truth reveal">
        <div className="ending-split-inner">
          <div className="ending-newspaper-mini-col">
            <div className="newspaper-sheet compact">
              <div className="newspaper-dateline">
                <span>{dateLine}</span>
                <span>{CONFIG.ENDINGS.NEWSPAPER_EDITION}</span>
              </div>
              <div className="newspaper-masthead compact">{CONFIG.ENDINGS.NEWSPAPER_NAME}</div>
              <div className="newspaper-headline compact">{CONFIG.ENDINGS.NEWSPAPER_HEADLINE}</div>
              <div className="newspaper-photo-wrap">
                <PrefectureIllustration />
              </div>
              <p className="newspaper-caption">
                The two catering staff leave the Préfecture de Police shortly after midnight.
              </p>
              <div className="newspaper-mini-stats">
                <span>Final suspicion: {suspicion} / 100</span>
                <span>Contradictions: {contradictionsCount}</span>
              </div>
            </div>

            <button
              type="button"
              className="ending-back-link"
              onClick={() => setView('frontpage')}
            >
              ← Back to Front Page
            </button>
          </div>

          <TruthPanelContent
            variant="walk-free"
            playerName={playerName}
            closingLine={closingLine}
            roundsSurvived={roundsSurvived}
            totalRounds={CONFIG.GAME_RULES.TOTAL_ROUNDS}
            contradictions={contradictions}
            revealedEvidence={revealedEvidence}
            knockSucceeded={knockSucceeded}
            knockUsed={knockUsed}
            downloadLabel="DOWNLOAD FRONT PAGE"
            onDownload={handleDownload}
            onPlayAgain={onPlayAgain}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="ending-newspaper-screen"
      role="dialog"
      aria-label="Le Courrier de Paris front page"
    >
      <div className="ending-newspaper-layout">
        <article className="newspaper-sheet tilted">
          <div className="newspaper-dateline">
            <span>{dateLine}</span>
            <span>{CONFIG.ENDINGS.NEWSPAPER_EDITION}</span>
          </div>

          <div className="newspaper-rule-heavy" />

          <h1 className="newspaper-masthead">{CONFIG.ENDINGS.NEWSPAPER_NAME}</h1>

          <div className="newspaper-rule-thin" />

          <h2 className="newspaper-headline">{CONFIG.ENDINGS.NEWSPAPER_HEADLINE}</h2>

          <p className="newspaper-subhead">
            Musée Lumière heist mystery deepens as {STORY_CASE.inspectorName} admits: &ldquo;
            {closingLine}&rdquo;
          </p>

          <div className="newspaper-rule-thin" />

          <div className="newspaper-body-grid">
            <div className="newspaper-left-col">
              <div className="newspaper-photo-wrap">
                <PrefectureIllustration />
              </div>
              <p className="newspaper-caption">
                The two catering staff leave the Préfecture de Police shortly after midnight.
              </p>
            </div>

            <div className="newspaper-right-col">
              <div className="newspaper-casefile-heading">FROM THE CASE FILE</div>
              <div className="newspaper-casefile-stat">
                Final suspicion: <strong>{suspicion} / 100</strong>
              </div>
              <div className="newspaper-casefile-stat">
                Contradictions caught: <strong>{contradictionsCount}</strong>
              </div>
              <p className="newspaper-casefile-note">{knockSummary}</p>
              <p className="newspaper-casefile-quote">
                &ldquo;{closingLine}&rdquo; said {STORY_CASE.inspectorShortName}.
              </p>
            </div>
          </div>

          <div className="newspaper-footer">
            <span className="newspaper-footer-left">
              INSIDE: WHO REALLY SWAPPED THE MONA LISA?
            </span>
            <button
              type="button"
              className="newspaper-footer-btn"
              onClick={() => setView('truth')}
            >
              THE TRUTH · PAGE 2 →
            </button>
          </div>
        </article>

        <aside className="ending-newspaper-sidebar">
          <h3 className="newspaper-sidebar-title">WALK FREE</h3>
          <p className="newspaper-sidebar-copy">
            You walked out into the Paris night. But how long will the cover hold?
          </p>

          <button
            type="button"
            className="ending-btn-amber full-width"
            onClick={() => setView('truth')}
          >
            SEE THE TRUTH
          </button>
          <button
            type="button"
            className="ending-btn-outline full-width"
            onClick={handleDownload}
          >
            SAVE FRONT PAGE
          </button>
          <button
            type="button"
            className="ending-btn-outline full-width"
            onClick={onPlayAgain}
          >
            PLAY AGAIN
          </button>
        </aside>
      </div>
    </div>
  );
}
