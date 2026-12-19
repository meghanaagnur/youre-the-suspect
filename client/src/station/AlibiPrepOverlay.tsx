/**
 * Hall Alibi Prep Overlay (`client/src/station/AlibiPrepOverlay.tsx`)
 *
 * Feature:
 *   Renders the 60-second `"ALIBI PREP"` timer bar at the top, the player's
 *   one-time Private Plan card, and Leo's speech bubble with 3 clickable /
 *   `1`–`3` keyboard reply choices.
 *
 * Use cases:
 *   - Let the player quickly lock in their separate-station cover plan before
 *     Leo goes into the interrogation room.
 */

import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import type { AlibiPrepController } from './useAlibiPrep.js';

interface AlibiPrepOverlayProps {
  prep: AlibiPrepController;
  hidden: boolean;
}

/**
 * Formats seconds as `MM:SS` for the top Alibi Prep countdown badge.
 *
 * @param totalSeconds - Remaining countdown seconds.
 * @returns Formatted clock string.
 */
function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Renders the Hall Alibi Prep timer, Private Plan card, and Leo dialogue box.
 *
 * @param props - Active `AlibiPrepController` and flag hiding overlay while Museum Map is open.
 * @returns Alibi Prep overlay JSX or null when prep is finished or map is open.
 */
export function AlibiPrepOverlay({ prep, hidden }: AlibiPrepOverlayProps) {
  if (!prep.isActive || hidden) {
    return null;
  }

  logCall('AlibiPrepOverlay.render', {
    secondsLeft: prep.secondsLeft,
    privateCardVisible: prep.privateCardVisible,
  });

  const urgent = prep.secondsLeft <= 10;

  return (
    <>
      <div className={`alibi-timer-bar ${urgent ? 'urgent' : ''}`} role="timer">
        <span className="alibi-timer-label">{STORY_CASE.alibiPrep.title}</span>
        <span className="alibi-timer-clock">{formatClock(prep.secondsLeft)}</span>
        <button type="button" className="alibi-ready-btn" onClick={prep.finishPrep}>
          Ready [ENTER]
        </button>
      </div>

      {prep.privateCardVisible && (
        <aside className="private-secret-card" role="dialog" aria-label="Your Private Plan">
          <div className="private-secret-stamp">PRIVATE · DO NOT TELL MOREAU</div>
          <p className="private-secret-text">{STORY_CASE.roles.playerSecret}</p>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.76rem', alignSelf: 'flex-end' }}
            onClick={prep.dismissPrivateCard}
          >
            Got it
          </button>
        </aside>
      )}

      <section className="rohan-dialog-panel" aria-label={`Talk with ${STORY_CASE.coSuspectName}`}>
        <div className="rohan-bubble">
          <span className="rohan-speaker-tag">
            {STORY_CASE.coSuspectName.toUpperCase()} (on the bench)
          </span>
          <p className="rohan-bubble-text">&ldquo;{prep.partnerBubble}&rdquo;</p>
        </div>

        <div className="rohan-choices">
          {STORY_CASE.alibiPrep.choices.map((choice) => {
            const picked = prep.selectedKeys.includes(choice.key);
            return (
              <button
                key={choice.key}
                type="button"
                className={`rohan-choice-btn ${picked ? 'picked' : ''}`}
                onClick={() => prep.selectChoice(choice.key)}
              >
                <span className="rohan-choice-key">{choice.key}</span>
                <span>{choice.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}
