/**
 * Step 2 "THE TRUTH" Screen (`client/src/endings/TruthPanelContent.tsx`)
 *
 * Feature:
 *   Clean, zero-scroll Step 2 screen shared by BOTH the Arrested and Walk-Free
 *   endings, sized to fit 1280×720 and 1920×1080 without scrollbars:
 *   - Left column: the 5-line heist timeline from `/story/case.ts`.
 *   - Right column: `"The clue that cracked you"` as two short side-by-side cards
 *     (`"YOU SAID"`, max 2 lines vs `"EVIDENCE E1"` [or matching clue], max 2 lines;
 *     NO third explanatory sentence), plus Leo's fate on ONE line beneath.
 *   - Actions: `"Download mugshot"` (or `"Download front page"`) and `"Play again"`.
 *
 * Use cases:
 *   - Present the heist reveal cleanly after Step 1 (`BOOKED` or Newspaper front page).
 */

import type { ContradictionRecord, EvidenceId, TranscriptEntry } from '../../../shared/types.js';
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
  transcript?: TranscriptEntry[];
  knockSucceeded: boolean;
  knockUsed: boolean;
  downloadLabel: string;
  onDownload: () => void;
  onBack?: () => void;
  onPlayAgain: () => void;
}

/**
 * Extracts the concise side-by-side `"YOU SAID"` quote and matching `"EVIDENCE E*"`
 * card for `"The clue that cracked you"`.
 */
function pickSideBySideClue(
  playerName: string,
  contradictions: ContradictionRecord[],
  revealedEvidence: EvidenceId[],
  transcript: TranscriptEntry[]
): { youSaid: string; evidenceId: EvidenceId; evidenceText: string } {
  const upperName = playerName.trim().toUpperCase();

  // 1. Prefer the strongest contradiction quote spoken by the player.
  let youSaid = '';
  let matchedEvidenceId: EvidenceId | null = null;

  if (contradictions.length > 0) {
    const strongest = [...contradictions].sort(
      (a, b) => b.severity - a.severity || b.timestamp - a.timestamp
    )[0];
    youSaid = strongest.new_quote?.trim() || strongest.earlier_quote?.trim() || '';
    const joined = `${strongest.earlier_quote} ${strongest.explanation}`.toUpperCase();
    for (const ev of STORY_CASE.evidence) {
      if (joined.includes(ev.id) || joined.includes(ev.label.toUpperCase())) {
        matchedEvidenceId = ev.id;
        break;
      }
    }
  }

  // 2. Fallback to the player's latest spoken line from the transcript.
  if (!youSaid) {
    const playerLines = transcript.filter(
      (entry) =>
        entry.kind === 'dialogue' &&
        entry.text.trim().length > 0 &&
        (entry.speaker.toUpperCase() === upperName || entry.speaker === 'PLAYER')
    );
    if (playerLines.length > 0) {
      youSaid = playerLines[playerLines.length - 1].text.trim();
    } else {
      youSaid = 'I was on the terrace the whole evening, nowhere near the gallery.';
    }
  }

  // 3. Pick matching evidence (or closest revealed, defaulting to E1 keycard log).
  const priority: EvidenceId[] = ['E1', 'E5', 'E4', 'E2', 'E3'];
  const evidenceId: EvidenceId =
    matchedEvidenceId ??
    priority.find((id) => revealedEvidence.includes(id)) ??
    'E1';
  const evidenceItem =
    STORY_CASE.evidence.find((e) => e.id === evidenceId) ?? STORY_CASE.evidence[0];

  return {
    youSaid,
    evidenceId,
    evidenceText: evidenceItem.text.replace('Suspect 1', playerName),
  };
}

/**
 * Renders the zero-scroll Step 2 `"THE TRUTH"` screen for both endings.
 *
 * @param props - Outcome variant, player info, contradictions, evidence, transcript, and handlers.
 * @returns Full-viewport two-column Step 2 JSX.
 */
export function TruthPanelContent({
  variant,
  playerName,
  contradictions,
  revealedEvidence,
  transcript = [],
  knockSucceeded,
  downloadLabel,
  onDownload,
  onBack,
  onPlayAgain,
}: TruthPanelContentProps) {
  logCall('TruthPanelContent.render', {
    variant,
    contradictionsCount: contradictions.length,
    knockSucceeded,
  });

  const { youSaid, evidenceId, evidenceText } = pickSideBySideClue(
    playerName,
    contradictions,
    revealedEvidence,
    transcript
  );

  // Exact 3-way Leo's Fate rule:
  const leoVouched = !knockSucceeded;
  const leoFateText = !leoVouched
    ? 'Leo walked free.'
    : variant === 'arrested'
      ? 'Leo was arrested too.'
      : 'Leo is under investigation.';

  return (
    <div className="truth-step-screen ending-slide-in" role="dialog" aria-label="The truth reveal">
      <div className="truth-step-container">
        <header className="truth-step-header">
          <div className="truth-step-kicker">CASE {STORY_CASE.crime.id} · CASE CLOSED</div>
          <h2 className="truth-step-title">THE TRUTH</h2>
        </header>

        <div className="truth-step-grid">
          {/* LEFT: 5-line heist timeline */}
          <section className="truth-timeline-card" aria-label="Actual timeline">
            <h3 className="truth-section-label">WHAT REALLY HAPPENED</h3>
            <div className="truth-timeline-list">
              {STORY_CASE.roles.truthTimeline.map((item) => (
                <div key={item.time} className="truth-timeline-row">
                  <span className="truth-timeline-time">{item.time}</span>
                  <span className="truth-timeline-event">{item.event}</span>
                </div>
              ))}
            </div>
            <div className="truth-summary-line">{STORY_CASE.roles.truthSummary}</div>
          </section>

          {/* RIGHT: Two short side-by-side clue cards + single-line Leo's fate */}
          <section className="truth-clue-column" aria-label="The clue that cracked you">
            <h3 className="truth-section-label">THE CLUE THAT CRACKED YOU</h3>

            <div className="truth-compare-grid">
              <div className="truth-compare-card you-said">
                <div className="truth-compare-heading">YOU SAID</div>
                <p className="truth-compare-quote">&ldquo;{youSaid}&rdquo;</p>
              </div>

              <div className="truth-compare-card evidence-card-mini">
                <div className="truth-compare-heading">EVIDENCE {evidenceId}</div>
                <p className="truth-compare-quote">{evidenceText}</p>
              </div>
            </div>

            <div className="truth-leo-fate-line">
              <span>Leo&apos;s fate:</span> <strong>{leoFateText}</strong>
            </div>
          </section>
        </div>

        <footer className="truth-step-actions">
          {onBack && (
            <button type="button" className="truth-back-btn" onClick={onBack}>
              ← {variant === 'arrested' ? 'Booked' : 'Front page'}
            </button>
          )}
          <div className="truth-step-actions-right">
            <button type="button" className="ending-btn-amber" onClick={onDownload}>
              {downloadLabel}
            </button>
            <button type="button" className="ending-btn-outline" onClick={onPlayAgain}>
              Play again
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
