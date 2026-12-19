/**
 * Hall Voice Alibi Prep Overlay (`client/src/station/AlibiPrepOverlay.tsx`)
 *
 * Feature:
 *   Renders the 90-second `"ALIBI PREP"` timer bar at the top and either:
 *   - **Live Voice mode**: Leo's live speech captions, `HOLD [SPACE] TO TALK TO LEO`
 *     Push-to-Talk bar with audio level meter, and a fallback toggle button.
 *   - **Fallback 3-choice mode**: Leo's speech bubble + 3 clickable / `1`–`3` reply choices
 *     when mic permission is denied or the Live session fails.
 *
 * Use cases:
 *   - Coordinate a real spoken alibi with Leo on the Hall bench for 90 seconds.
 *   - Seamlessly fall back to 3 text choices so the game can never stall.
 */

import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import type { AlibiPrepController } from './useAlibiPrep.js';

interface AlibiPrepOverlayProps {
  prep: AlibiPrepController;
  playerName: string;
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
 * Renders the 90-second Hall Voice Alibi timer and either Live PTT controls or 3-choice fallback.
 *
 * @param props - Active `AlibiPrepController`, player name, and hidden flag (when map open).
 * @returns Alibi Prep overlay JSX or null when finished/hidden.
 */
export function AlibiPrepOverlay({ prep, playerName, hidden }: AlibiPrepOverlayProps) {
  if (!prep.isActive || hidden) {
    return null;
  }

  logCall('AlibiPrepOverlay.render', {
    mode: prep.mode,
    secondsLeft: prep.secondsLeft,
    voiceStatus: prep.voiceStatus,
  });

  const urgent = prep.secondsLeft <= 15;

  return (
    <>
      <div className={`alibi-timer-bar ${urgent ? 'urgent' : ''}`} role="timer">
        <span className="alibi-timer-label">{STORY_CASE.alibiPrep.title}</span>
        <span className="alibi-timer-clock">{formatClock(prep.secondsLeft)}</span>
        <button type="button" className="alibi-ready-btn" onClick={prep.finishPrep}>
          Ready [ENTER]
        </button>
      </div>

      {prep.mode === 'voice' ? (
        <section className="rohan-dialog-panel voice-alibi-panel" aria-label="Voice Alibi with Leo">
          <div className="rohan-bubble">
            <div className="voice-alibi-bubble-head">
              <span className="rohan-speaker-tag">
                LEO (on the bench) ·{' '}
                {prep.voiceStatus === 'connecting'
                  ? 'CONNECTING…'
                  : prep.isLeoSpeaking
                    ? 'SPEAKING'
                    : 'LISTENING'}
              </span>
              <button
                type="button"
                className="voice-fallback-link"
                onClick={() => prep.switchToFallback('Switched to quick choices.')}
              >
                Use text choices
              </button>
            </div>
            <p className="rohan-bubble-text">
              {prep.latestLeoLine
                ? `“${prep.latestLeoLine}”`
                : prep.voiceStatus === 'connecting'
                  ? 'Connecting voice line with Leo…'
                  : 'Hold Space to coordinate your alibi with Leo.'}
            </p>
            {prep.latestPlayerLine && (
              <p className="voice-player-echo">
                <strong>{playerName.toUpperCase()}:</strong> {prep.latestPlayerLine}
              </p>
            )}
          </div>

          <button
            type="button"
            className={`voice-ptt-btn ${prep.isPlayerTalking ? 'active' : ''}`}
            disabled={prep.voiceStatus !== 'connected'}
            onMouseDown={prep.startTalkingToLeo}
            onMouseUp={prep.stopTalkingToLeo}
            onMouseLeave={prep.stopTalkingToLeo}
            onTouchStart={(e) => {
              e.preventDefault();
              prep.startTalkingToLeo();
            }}
            onTouchEnd={prep.stopTalkingToLeo}
          >
            <span className="voice-ptt-dot" aria-hidden="true" />
            <span>
              {prep.isPlayerTalking
                ? 'TALKING TO LEO — RELEASE [SPACE] WHEN DONE'
                : 'HOLD [SPACE] TO TALK TO LEO'}
            </span>
            <span
              className="voice-ptt-meter"
              style={{ transform: `scaleX(${Math.min(1, prep.micLevel * 5)})` }}
              aria-hidden="true"
            />
          </button>
        </section>
      ) : (
        <section className="rohan-dialog-panel" aria-label="Fallback Alibi Choices with Leo">
          <div className="rohan-bubble">
            <div className="voice-alibi-bubble-head">
              <span className="rohan-speaker-tag">LEO (on the bench · QUICK CHOICES)</span>
              {prep.fallbackReason && (
                <span className="voice-fallback-note">{prep.fallbackReason}</span>
              )}
            </div>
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
      )}
    </>
  );
}
