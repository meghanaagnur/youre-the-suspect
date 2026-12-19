/**
 * Shared Truth Reveal Panel (`client/src/endings/TruthPanelContent.tsx`)
 *
 * Feature:
 *   Reusable right-side panel rendered on both the ARRESTED split screen and
 *   THE TRUTH page of the WALK FREE ending, matching the uploaded design mockup.
 *
 * Use cases:
 *   - Display the outcome stamp (`ARRESTED` red tilted stamp or `WALK FREE` amber).
 *   - Show the 3 core stat cards (rounds survived, contradictions caught, knock heard).
 *   - Reveal `THE TRUTH` timeline from `story/case.ts`, `"Rohan did it. You covered for him."`,
 *     and the parchment `THE CLUE THAT MATTERED` callout.
 *   - Provide PNG download and `PLAY AGAIN` buttons.
 */

import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

interface TruthPanelContentProps {
  variant: 'arrested' | 'walk-free';
  closingLine: string;
  roundsSurvived: number;
  totalRounds: number;
  contradictionsCount: number;
  knockSucceeded: boolean;
  knockUsed: boolean;
  downloadLabel: string;
  onDownload: () => void;
  onPlayAgain: () => void;
}

/**
 * Formats timeline entries matching the compact `8:40` / `8:52` / `9:05` style in the mockup.
 *
 * @param time - Time string from `STORY_CASE.roles.truthTimeline`.
 * @returns Stripped short time like `"8:40"`.
 */
function shortTime(time: string): string {
  return time.replace(/\s*PM$/i, '').trim();
}

/**
 * Renders the shared truth reveal panel for both ARRESTED and WALK FREE endings.
 *
 * @param props - Outcome variant, closing quote, run stats, and action callbacks.
 * @returns Truth reveal JSX panel.
 */
export function TruthPanelContent({
  variant,
  closingLine,
  roundsSurvived,
  totalRounds,
  contradictionsCount,
  knockSucceeded,
  knockUsed,
  downloadLabel,
  onDownload,
  onPlayAgain,
}: TruthPanelContentProps) {
  logCall('TruthPanelContent.render', {
    variant,
    roundsSurvived,
    contradictionsCount,
    knockSucceeded,
    knockUsed,
  });

  const knockCount = knockUsed ? 1 : 0;

  return (
    <div className="ending-truth-panel">
      <div className="ending-stamp-wrap">
        {variant === 'arrested' ? (
          <div className="ending-stamp-arrested">ARRESTED</div>
        ) : (
          <div className="ending-stamp-walkfree">WALK FREE</div>
        )}
      </div>

      <p className="ending-booked-line">
        {variant === 'arrested'
          ? 'Booked for: theft of the silver modak offering, Kasba Peth pandal.'
          : 'Released without charge — for now.'}
      </p>

      {closingLine && (
        <p className="ending-closing-quote">
          &ldquo;{closingLine}&rdquo; <span>— Inspector Deshmukh</span>
        </p>
      )}

      <div className="ending-stats-row">
        <div className="ending-stat-card">
          <div className="ending-stat-value neutral">
            {roundsSurvived} / {totalRounds}
          </div>
          <div className="ending-stat-label">rounds survived</div>
        </div>

        <div className="ending-stat-card">
          <div className="ending-stat-value red">{contradictionsCount}</div>
          <div className="ending-stat-label">
            {contradictionsCount === 1 ? 'contradiction caught' : 'contradictions caught'}
          </div>
        </div>

        <div className="ending-stat-card">
          <div className="ending-stat-value amber">{knockCount}</div>
          <div className="ending-stat-label">
            {knockSucceeded ? 'knock saved answer' : knockUsed ? 'knock heard' : 'knock used'}
          </div>
        </div>
      </div>

      <div className="ending-truth-section">
        <h3 className="ending-truth-heading">THE TRUTH</h3>
        <div className="ending-timeline-list">
          {STORY_CASE.roles.truthTimeline.map((item, idx) => {
            const isLast = idx === STORY_CASE.roles.truthTimeline.length - 1;
            return (
              <div key={item.time} className="ending-timeline-row">
                <span className="ending-timeline-time">{shortTime(item.time)}</span>
                <span className="ending-timeline-event">
                  {item.event}
                  {isLast && (
                    <>
                      {' '}
                      <strong className="ending-truth-culprit">
                        Rohan did it.
                      </strong>{' '}
                      You covered for him.
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="ending-clue-box">
        <div className="ending-clue-label">THE CLUE THAT MATTERED</div>
        <p className="ending-clue-text">
          Rohan said he stayed at the chai stall until 9:00. {STORY_CASE.roles.keyClue}
        </p>
      </div>

      <div className="ending-actions-row">
        <button type="button" className="ending-btn-amber" onClick={onDownload}>
          {downloadLabel}
        </button>
        <button type="button" className="ending-btn-outline" onClick={onPlayAgain}>
          PLAY AGAIN
        </button>
      </div>
    </div>
  );
}
