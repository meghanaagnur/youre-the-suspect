/**
 * Verdict Screen (`client/src/screens/VerdictScreen.tsx`)
 *
 * Feature:
 *   Final case file screen stamping "ARRESTED" (red) or "WALK FREE" /
 *   "WALK FREE (BARELY)" (amber), final suspicion score, and every caught
 *   contradiction with both conflicting quotes displayed side by side.
 *
 * Use cases:
 *   - Deliver a satisfying dramatic payoff at the end of round 5 or suspicion 100.
 *   - Let players inspect every mistake caught by the Gemini 4 Neon Analyst.
 */

import { CONFIG } from '../../../shared/config.js';
import type { GameState } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface VerdictScreenProps {
  state: GameState;
  onPlayAgain: () => void;
}

/**
 * Renders the stamped final verdict dossier and side-by-side contradiction breakdown.
 *
 * @param props - Completed `GameState` and replay handler.
 * @returns Verdict screen JSX.
 */
export function VerdictScreen({ state, onPlayAgain }: VerdictScreenProps) {
  const verdict = state.verdict ?? 'WALK FREE';
  const isArrested = verdict === 'ARRESTED';

  logCall('VerdictScreen.render', {
    verdict,
    suspicion: state.suspicion,
    contradictionCount: state.contradictions.length,
  });

  return (
    <main className="screen-frame verdict-screen">
      <section className="verdict-card">
        <div className="verdict-header">
          <div className={`verdict-stamp ${isArrested ? 'arrested' : ''}`}>
            {verdict}
          </div>

          <div className="verdict-score-row">
            <span className="verdict-score-value">
              {state.suspicion} / {CONFIG.GAME_RULES.MAX_SUSPICION}
            </span>
            <span className="verdict-score-label">FINAL SUSPICION SCORE</span>
          </div>

          <p className="verdict-reason">
            {state.verdictReason ??
              `${state.suspects.suspect1} & ${state.suspects.suspect2} — Case ${CONFIG.CASE_FILE.id}`}
          </p>
        </div>

        <div className="contradictions-section">
          <h2 className="section-heading">
            Contradictions Caught ({state.contradictions.length})
          </h2>

          {state.contradictions.length === 0 ? (
            <div className="no-contradictions">
              No contradictions logged by the forensic Analyst. Your stories held together.
            </div>
          ) : (
            <div className="contradiction-list">
              {state.contradictions.map((item, idx) => (
                <article key={item.id} className="contradiction-case-item">
                  <div className="contradiction-meta">
                    <span>
                      #{idx + 1} · {item.speaker.toUpperCase()}
                    </span>
                    <span>
                      SEVERITY {item.severity} (+{item.suspicionAdded} SUSPICION)
                    </span>
                  </div>

                  <div className="quote-compare-grid">
                    <div className="quote-box">
                      <div className="quote-box-label">Earlier Statement / Fact</div>
                      <p className="quote-box-text">&ldquo;{item.earlier_quote}&rdquo;</p>
                    </div>
                    <div className="quote-box">
                      <div className="quote-box-label">New Contradicting Statement</div>
                      <p className="quote-box-text">&ldquo;{item.new_quote}&rdquo;</p>
                    </div>
                  </div>

                  <p className="contradiction-explanation">{item.explanation}</p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="verdict-actions">
          <button type="button" className="btn-primary" onClick={onPlayAgain}>
            New Interrogation
          </button>
        </div>
      </section>
    </main>
  );
}
