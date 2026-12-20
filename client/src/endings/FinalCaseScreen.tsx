/**
 * Unified Closed-Case-File Final Screen (`client/src/endings/FinalCaseScreen.tsx`)
 *
 * Feature:
 *   Single zero-scroll final screen replacing both old ending steps for BOTH Arrested
 *   and Walk-Free outcomes. Styled as a closed case file laid out on a dark desk,
 *   engineered to fit cleanly at both `1280×720` and `1920×1080` with zero scrollbars.
 *
 * Use cases:
 *   - Arrested: tilted seamless 3-up mugshot sheet + red `ARRESTÉE / ARRESTED` stamp.
 *   - Walk Free: tilted `SUSPECTS FREED` newspaper front-page clipping + amber `WALK FREE` stamp.
 *   - Right column: 5-line heist timeline with red/grey evidence pins (`Moreau found X of 5.`),
 *     side-by-side full-text clue cards (`NO "…" truncation`), and single Leo fate stamp.
 */

import { useMemo } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { ContradictionRecord, EvidenceId, TranscriptEntry } from '../../../shared/types.js';
import type { CapturedMugshotPhotos } from '../booking/bookingTypes.js';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { formatNewspaperDate } from './endingExport.js';

interface FinalCaseScreenProps {
  variant: 'arrested' | 'walk-free';
  playerName: string;
  closingLine: string;
  suspicion?: number;
  roundsAnswered: number;
  totalRounds: number;
  contradictions: ContradictionRecord[];
  revealedEvidence: EvidenceId[];
  transcript?: TranscriptEntry[];
  knockUsed: boolean;
  knockSucceeded: boolean;
  leoVouched?: boolean;
  sheetDataUrl?: string | null;
  pressPhotoUrl?: string | null;
  capturedPhotos?: CapturedMugshotPhotos | null;
  downloadLabel: string;
  onDownload: () => void;
  onPlayAgain: () => void;
}

/** Evidence mapping unlocking red pins on the 5-line heist timeline. */
const TIMELINE_EVIDENCE_MAP: Record<string, EvidenceId> = {
  '21:38': 'E2',
  '21:41': 'E1',
  '21:55': 'E5',
};

/** Counts non-empty words in a spoken quote. */
function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Selects full-text clue content (never truncating with ellipsis). */
function resolveClueDisplay(
  variant: 'arrested' | 'walk-free',
  playerName: string,
  contradictions: ContradictionRecord[],
  revealedEvidence: EvidenceId[],
  transcript: TranscriptEntry[]
): {
  heading: string;
  mode: 'pair' | 'pattern';
  youSaid?: string;
  evidenceLabel?: string;
  evidenceText?: string;
  patternText?: string;
} {
  const upperName = playerName.trim().toUpperCase();
  const safeName = playerName.trim() || 'Suspect';
  const priority: EvidenceId[] = ['E1', 'E5', 'E4', 'E2', 'E3'];

  // 1. Strongest contradiction where the player made a real claim (>= 4 words).
  const realContradictions = contradictions
    .filter((c) => wordCount(c.new_quote || '') >= 4 || wordCount(c.earlier_quote || '') >= 4)
    .sort((a, b) => b.severity - a.severity || b.timestamp - a.timestamp);

  if (realContradictions.length > 0) {
    const strongest = realContradictions[0];
    const youSaid =
      wordCount(strongest.new_quote || '') >= 4
        ? strongest.new_quote.trim()
        : strongest.earlier_quote.trim();
    const joined = `${strongest.earlier_quote} ${strongest.explanation}`.toUpperCase();
    let matchedId: EvidenceId | null = null;
    for (const ev of STORY_CASE.evidence) {
      if (joined.includes(ev.id) || joined.includes(ev.label.toUpperCase())) {
        matchedId = ev.id;
        break;
      }
    }
    const evidenceId = matchedId ?? priority.find((id) => revealedEvidence.includes(id)) ?? 'E1';
    const item = STORY_CASE.evidence.find((e) => e.id === evidenceId) ?? STORY_CASE.evidence[0];
    return {
      heading: variant === 'arrested' ? 'WHAT CRACKED YOU' : 'WHAT ALMOST CRACKED YOU',
      mode: 'pair',
      youSaid,
      evidenceLabel: `EVIDENCE ${evidenceId}`,
      evidenceText: item.text.replace('Suspect 1', safeName),
    };
  }

  // 2. Fallback when no contradiction contained a real >= 4 word claim.
  if (variant === 'arrested') {
    const evasiveCount = transcript.filter(
      (e) =>
        e.kind === 'system' &&
        (e.speaker.toUpperCase().includes('EVASIVE') ||
          e.text.toLowerCase().includes('dodged') ||
          e.text.toLowerCase().includes('hesitated'))
    ).length;
    const dodgedCount = Math.max(1, evasiveCount || 4);
    return {
      heading: 'WHAT SANK YOU',
      mode: 'pattern',
      patternText: `You dodged ${dodgedCount} ${dodgedCount === 1 ? 'question' : 'questions'} about the 21:41 keycard.`,
    };
  }

  // Walk free with no strong contradiction: pair real spoken claim (>= 4 words) or closest unshown clue card.
  const playerClaims = transcript.filter(
    (entry) =>
      entry.kind === 'dialogue' &&
      wordCount(entry.text) >= 4 &&
      (entry.speaker.toUpperCase() === upperName || entry.speaker === 'PLAYER')
  );
  if (playerClaims.length > 0) {
    const unshownId =
      (['E4', 'E1', 'E5', 'E2', 'E3'] as EvidenceId[]).find((id) => !revealedEvidence.includes(id)) ??
      priority.find((id) => revealedEvidence.includes(id)) ??
      'E4';
    const isUnshown = !revealedEvidence.includes(unshownId);
    const item = STORY_CASE.evidence.find((e) => e.id === unshownId) ?? STORY_CASE.evidence[0];
    return {
      heading: 'WHAT ALMOST CRACKED YOU',
      mode: 'pair',
      youSaid: playerClaims[playerClaims.length - 1].text.trim(),
      evidenceLabel: isUnshown ? `EVIDENCE ${unshownId} · NOT SHOWN` : `EVIDENCE ${unshownId}`,
      evidenceText: item.text.replace('Suspect 1', safeName),
    };
  }

  return {
    heading: 'WHAT ALMOST CRACKED YOU',
    mode: 'pair',
    youSaid: 'No conflicting claim slipped out before questioning closed.',
    evidenceLabel: revealedEvidence.includes('E4') ? 'EVIDENCE E4' : 'EVIDENCE E4 · NOT SHOWN',
    evidenceText: 'A 21:45 terrace photo without you in it. Moreau never asked.',
  };
}

/**
 * Renders the single zero-scroll closed-case-file final screen for both endings.
 *
 * @param props - Outcome variant, player metadata, evidence, transcript, mugshot sheet, and actions.
 * @returns Full-viewport final case-file JSX.
 */
export function FinalCaseScreen({
  variant,
  playerName,
  closingLine,
  suspicion = 0,
  roundsAnswered,
  totalRounds,
  contradictions,
  revealedEvidence,
  transcript = [],
  knockUsed,
  knockSucceeded,
  leoVouched,
  sheetDataUrl = null,
  pressPhotoUrl = null,
  capturedPhotos = null,
  downloadLabel,
  onDownload,
  onPlayAgain,
}: FinalCaseScreenProps) {
  const dateLine = useMemo(() => formatNewspaperDate(), []);
  const isArrested = variant === 'arrested';
  const eyebrow = isArrested
    ? CONFIG.ENDINGS.NEWSPAPER_NAME
    : `CASE ${CONFIG.CASE_FILE.id} · CASE CLOSED`;
  const headline = isArrested
    ? CONFIG.ENDINGS.NEWSPAPER_ARREST_HEADLINE
    : "YOU WALKED. THE PAINTING DIDN'T COME BACK.";

  const foundCount = STORY_CASE.roles.truthTimeline.filter((row) => {
    const mapped = TIMELINE_EVIDENCE_MAP[row.time];
    return Boolean(mapped && revealedEvidence.includes(mapped));
  }).length;

  const clue = useMemo(
    () => resolveClueDisplay(variant, playerName, contradictions, revealedEvidence, transcript),
    [variant, playerName, contradictions, revealedEvidence, transcript]
  );

  const resolvedLeoVouched = leoVouched ?? !knockSucceeded;
  const leoArrested = isArrested && resolvedLeoVouched;

  logCall('FinalCaseScreen.render', {
    variant,
    foundCount,
    contradictionsCount: contradictions.length,
    leoArrested,
  });

  return (
    <div
      className="final-case-desk"
      role="dialog"
      aria-label={isArrested ? 'Case closed: Suspect arrested' : 'Case closed: Suspects freed'}
    >
      <div className="final-case-shell">
        {/* TOP: Newspaper Masthead (Arrested) or Case Closed Banner (Walk Free) */}
        <header className="final-case-masthead">
          <div className="final-masthead-name">{eyebrow}</div>
          <h1 className="final-masthead-headline">{headline}</h1>
        </header>

        {/* CENTER: 55% Left Artifact | 45% Right Case File */}
        <div className="final-case-columns">
          {/* LEFT COLUMN (55%): Pinned tilted mugshot sheet OR Walk-Free newspaper clipping */}
          <div className="final-col-left">
            <div className={`final-pinned-artifact ${isArrested ? 'mugshot' : 'newspaper'}`}>
              <span className="final-desk-pin" aria-hidden="true" />
              {isArrested ? (
                <>
                  {sheetDataUrl ? (
                    <img
                      src={sheetDataUrl}
                      alt={`${playerName} seamless landscape mugshot sheet`}
                      className="final-mugshot-sheet-img"
                    />
                  ) : capturedPhotos ? (
                    <div className="final-mugshot-fallback-triptych">
                      <img src={capturedPhotos.leftProfile} alt="Left profile" />
                      <img src={capturedPhotos.front} alt="Front" />
                      <img src={capturedPhotos.rightProfile} alt="Right profile" />
                    </div>
                  ) : null}
                  <div className="final-corner-stamp arrested">ARRESTÉE / ARRESTED</div>
                </>
              ) : (
                <article className="final-clip-paper">
                  <div className="final-clip-date">
                    <span>{dateLine}</span>
                    <span>{CONFIG.ENDINGS.NEWSPAPER_EDITION}</span>
                  </div>
                  <div className="final-clip-rule" />
                  <div className="final-clip-title">{CONFIG.ENDINGS.NEWSPAPER_NAME}</div>
                  <div className="final-clip-headline">SUSPECTS FREED</div>
                  <p className="final-clip-subhead">
                    Mona Lisa still missing as {STORY_CASE.inspectorName} closes the night&apos;s questioning
                  </p>
                  <div className="final-clip-photo-wrap">
                    {pressPhotoUrl ? (
                      <img
                        src={pressPhotoUrl}
                        alt={`${playerName} and Leo leaving the Préfecture de Police`}
                        className="final-clip-photo"
                      />
                    ) : (
                      <div className="final-clip-photo-placeholder">
                        PRÉFECTURE DE POLICE
                      </div>
                    )}
                    <div className="final-corner-stamp freed">WALKED FREE</div>
                  </div>
                  <p className="final-clip-caption">
                    {playerName} and Leo leave the Préfecture de Police at 01:20, shielding their
                    faces from photographers. Neither spoke.
                  </p>
                  <div className="final-clip-foot">
                    <span>Final suspicion: {suspicion} / 100</span>
                    <span className="final-clip-quote">
                      &ldquo;{closingLine}&rdquo; — Moreau
                    </span>
                  </div>
                </article>
              )}
            </div>

            {isArrested && (
              <p className="final-moreau-quote">
                &ldquo;{closingLine}&rdquo; <span>— {STORY_CASE.inspectorName}</span>
              </p>
            )}
          </div>

          {/* RIGHT COLUMN (45%): Timeline + Clue + Leo Fate */}
          <div className="final-col-right">
            <section className="final-panel" aria-label="What really happened">
              <h2 className="final-panel-label">WHAT REALLY HAPPENED</h2>
              <div className="final-timeline-list">
                {STORY_CASE.roles.truthTimeline.map((item) => {
                  const evId = TIMELINE_EVIDENCE_MAP[item.time];
                  const uncovered = Boolean(evId && revealedEvidence.includes(evId));
                  return (
                    <div key={item.time} className="final-timeline-row">
                      <span
                        className={`final-pin-dot ${uncovered ? 'red' : 'grey'}`}
                        title={
                          uncovered
                            ? `Uncovered with ${evId}`
                            : 'Never uncovered by Moreau'
                        }
                      />
                      <span className="final-timeline-time">{item.time}</span>
                      <span className="final-timeline-event">{item.event}</span>
                    </div>
                  );
                })}
              </div>
              <div className="final-found-count">
                <span>
                  Moreau found <strong>{foundCount} of 5</strong>.
                </span>
                <span className="final-found-legend">
                  <span className="final-legend-item">
                    <span className="final-pin-dot red" /> found
                  </span>
                  <span className="final-legend-item">
                    <span className="final-pin-dot grey" /> missed
                  </span>
                </span>
              </div>
            </section>

            <section className="final-panel" aria-label={clue.heading}>
              <h2 className="final-panel-label">{clue.heading}</h2>
              {clue.mode === 'pair' ? (
                <div className="final-clue-pair">
                  <div className="final-clue-card said">
                    <div className="final-clue-card-head">YOU SAID</div>
                    <p className="final-clue-card-text">&ldquo;{clue.youSaid}&rdquo;</p>
                  </div>
                  <div className="final-clue-card ev">
                    <div className="final-clue-card-head">{clue.evidenceLabel ?? 'EVIDENCE'}</div>
                    <p className="final-clue-card-text">{clue.evidenceText}</p>
                  </div>
                </div>
              ) : (
                <div className="final-clue-pattern">
                  <p className="final-clue-pattern-text">{clue.patternText}</p>
                </div>
              )}
            </section>

            <div className="final-leo-row">
              <span className={`final-leo-stamp ${leoArrested ? 'arrested' : 'freed'}`}>
                {leoArrested ? 'LEO: ARRESTED' : 'LEO: WALKED FREE'}
              </span>
            </div>
          </div>
        </div>

        {/* BOTTOM BAR */}
        <footer className="final-case-footer">
          <div className="final-stats-inline">
            Rounds {roundsAnswered}/{totalRounds} &nbsp;·&nbsp; Contradictions {contradictions.length} &nbsp;·&nbsp; Knocks {knockUsed ? 1 : 0}
          </div>
          <div className="final-footer-actions">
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
