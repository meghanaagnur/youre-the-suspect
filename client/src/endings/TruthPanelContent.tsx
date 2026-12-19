/**
 * Shared Truth Reveal Panel (`client/src/endings/TruthPanelContent.tsx`)
 *
 * Feature:
 *   Reusable right-side panel rendered on both the ARRESTED split screen and
 *   THE TRUTH page of the WALK FREE ending for "The Mona Lisa Switch".
 *
 * Use cases:
 *   - Display the outcome stamp (`ARRESTED` + `"SUSPECT ARRESTED IN MONA LISA SWITCH"`
 *     press banner, or `WALK FREE` amber).
 *   - Show the 3 core stat cards (rounds survived, contradictions caught, knock heard).
 *   - Reveal `THE TRUTH` 5-step heist timeline from `/story/case.ts`, `"THE CLUE THAT CRACKED YOU"`
 *     (strongest transcript contradiction, or closest revealed evidence), and Leo's fate.
 *   - Provide PNG download and `PLAY AGAIN` buttons.
 */

import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId } from '../../../shared/types.js';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

interface TruthPanelContentProps {
  variant: 'arrested' | 'walk-free';
  playerName: string;
  closingLine: string;
  roundsSurvived: number;
  totalRounds: number;
  contradictions: ContradictionRecord[];
  revealedEvidence: EvidenceId[];
  knockSucceeded: boolean;
  knockUsed: boolean;
  downloadLabel: string;
  onDownload: () => void;
  onPlayAgain: () => void;
}

/**
 * Selects the strongest contradiction from the transcript; if none were caught,
 * picks the revealed evidence item that came closest to cracking the cover plan.
 *
 * @param contradictions - Contradictions logged during interrogation.
 * @param revealedEvidence - Evidence IDs revealed by Inspector Moreau.
 * @param playerName - Active player display name.
 * @returns Concise text explaining the decisive clue.
 */
function pickDecisiveClue(
  contradictions: ContradictionRecord[],
  revealedEvidence: EvidenceId[],
  playerName: string
): string {
  if (contradictions.length > 0) {
    const strongest = [...contradictions].sort(
      (a, b) => b.severity - a.severity || b.timestamp - a.timestamp
    )[0];
    return `"${strongest.earlier_quote}" vs "${strongest.new_quote}" — ${strongest.explanation}`;
  }

  const priority: EvidenceId[] = ['E1', 'E5', 'E4', 'E2', 'E3'];
  const closestId = priority.find((id) => revealedEvidence.includes(id));
  if (closestId) {
    const item = STORY_CASE.evidence.find((e) => e.id === closestId);
    if (item) {
      return `${item.label}: ${item.text.replace('Suspect 1', playerName)}`;
    }
  }

  return STORY_CASE.roles.defaultKeyClue;
}

/**
 * Renders the shared truth reveal panel for both ARRESTED and WALK FREE endings.
 *
 * @param props - Outcome variant, player name, closing quote, contradictions, evidence, stats, and handlers.
 * @returns Truth reveal JSX panel.
 */
export function TruthPanelContent({
  variant,
  playerName,
  closingLine,
  roundsSurvived,
  totalRounds,
  contradictions,
  revealedEvidence,
  knockSucceeded,
  knockUsed,
  downloadLabel,
  onDownload,
  onPlayAgain,
}: TruthPanelContentProps) {
  const contradictionsCount = contradictions.length;
  logCall('TruthPanelContent.render', {
    variant,
    roundsSurvived,
    contradictionsCount,
    knockSucceeded,
    knockUsed,
  });

  const knockCount = knockUsed ? 1 : 0;
  const decisiveClue = pickDecisiveClue(contradictions, revealedEvidence, playerName);
  // Exact 3-way Leo's Fate rule:
  // - Leo didn't vouch (valid glass knock landed) -> "Leo walked free"
  // - Leo vouched AND player was arrested -> "Leo was arrested too"
  // - Otherwise (Leo vouched while player walked free) -> "Leo is under investigation"
  const leoVouched = !knockSucceeded;
  const leoFateHeadline = !leoVouched
    ? 'Leo walked free'
    : variant === 'arrested'
      ? 'Leo was arrested too'
      : 'Leo is under investigation';
  const leoFateDetail = !leoVouched
    ? 'He stayed disciplined under Moreau’s questioning and never vouched for you.'
    : variant === 'arrested'
      ? 'His vouching slip tied you together, and his initials on the 21:55 delivery note sealed it.'
      : 'His vouching slip kept Moreau’s eyes on him — and the loading-dock note still bears his initials.';

  return (
    <div className="ending-truth-panel">
      <div className="ending-stamp-wrap">
        {variant === 'arrested' ? (
          <div className="ending-stamp-arrested">ARRESTED</div>
        ) : (
          <div className="ending-stamp-walkfree">WALK FREE</div>
        )}
      </div>

      {variant === 'arrested' && (
        <div
          style={{
            fontFamily: "'Oswald', sans-serif",
            fontSize: '0.9rem',
            letterSpacing: '0.1em',
            color: '#F2B33D',
            textTransform: 'uppercase',
            marginBottom: '0.35rem',
          }}
        >
          {CONFIG.ENDINGS.NEWSPAPER_NAME} · {CONFIG.ENDINGS.NEWSPAPER_ARREST_HEADLINE}
        </div>
      )}

      <p className="ending-booked-line">
        {variant === 'arrested'
          ? 'Booked for: theft and forgery switch of the Mona Lisa, Musée Lumière.'
          : 'Released from the Préfecture de Police — for now.'}
      </p>

      {closingLine && (
        <p className="ending-closing-quote">
          &ldquo;{closingLine}&rdquo; <span>— {STORY_CASE.inspectorName}</span>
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
                <span className="ending-timeline-time">{item.time}</span>
                <span className="ending-timeline-event">
                  {item.event}
                  {isLast && (
                    <>
                      {' '}
                      <strong className="ending-truth-culprit">
                        {STORY_CASE.roles.truthSummary}
                      </strong>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="ending-clue-box">
        <div className="ending-clue-label">THE CLUE THAT CRACKED YOU</div>
        <p className="ending-clue-text">{decisiveClue}</p>
        <div
          style={{
            marginTop: '0.55rem',
            paddingTop: '0.5rem',
            borderTop: '1px solid rgba(20, 24, 32, 0.16)',
            fontSize: '0.8rem',
            lineHeight: 1.4,
            color: '#2d313a',
          }}
        >
          <strong>LEO&apos;S FATE: {leoFateHeadline}</strong> — {leoFateDetail}
        </div>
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
