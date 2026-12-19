/**
 * Push-to-Talk Control Bar (`client/src/components/PushToTalkBar.tsx`)
 *
 * Feature:
 *   Bottom control bar housing the two tactile hold-to-answer buttons for
 *   Suspect 1 (`SPACE`) and Suspect 2 (`ENTER`), amber turn glow, live mic bar,
 *   and hesitation countdown indicator.
 *
 * Use cases:
 *   - Let both players share one laptop comfortably using mouse/touch or keyboard.
 *   - Visually indicate whose turn it is so the other player avoids interruption penalties.
 */

import { CONFIG } from '../../../shared/config.js';
import type { SuspectSlot, SuspectsPair } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface PushToTalkBarProps {
  suspects: SuspectsPair;
  currentSuspect: SuspectSlot | null;
  activeSpeaker: SuspectSlot | null;
  disabled: boolean;
  micAudioLevel: number;
  hesitationSecondsLeft: number | null;
  onPress: (slot: SuspectSlot) => void;
  onRelease: (slot: SuspectSlot) => void;
}

/**
 * Renders both Push-to-Talk suspect buttons and the hesitation warning strip.
 *
 * @param props - Turn state, speaker state, mic RMS level, hesitation timer, and callbacks.
 * @returns Push-to-Talk bar JSX.
 */
export function PushToTalkBar({
  suspects,
  currentSuspect,
  activeSpeaker,
  disabled,
  micAudioLevel,
  hesitationSecondsLeft,
  onPress,
  onRelease,
}: PushToTalkBarProps) {
  logCall('PushToTalkBar.render', {
    currentSuspect,
    activeSpeaker,
    disabled,
    hesitationSecondsLeft,
  });

  const isUrgentHesitation =
    hesitationSecondsLeft !== null &&
    hesitationSecondsLeft <= CONFIG.GAME_RULES.HESITATION_WARNING_SECONDS;

  const targetName = currentSuspect ? suspects[currentSuspect] : 'Suspect';

  const seats: Array<{ slot: SuspectSlot; keyLabel: string; name: string }> = [
    { slot: 'suspect1', keyLabel: 'SPACE', name: suspects.suspect1 },
    { slot: 'suspect2', keyLabel: 'ENTER', name: suspects.suspect2 },
  ];

  return (
    <footer className="ptt-bar" aria-label="Push to talk controls">
      <div className={`hesitation-strip ${isUrgentHesitation ? 'urgent' : ''}`}>
        {activeSpeaker
          ? `Recording ${suspects[activeSpeaker]}... Release to send answer.`
          : hesitationSecondsLeft !== null
            ? `${targetName}, answer within ${hesitationSecondsLeft}s (+${CONFIG.GAME_RULES.SUSPICION_DELTAS.HESITATED} suspicion if you hesitate)`
            : 'Hold your assigned button or key ONLY while speaking.'}
      </div>

      <div className="ptt-grid">
        {seats.map(({ slot, keyLabel, name }) => {
          const isTurn = currentSuspect === slot;
          const isTalking = activeSpeaker === slot;
          const eyebrow = isTalking
            ? 'LIVE MIC STREAMING'
            : isTurn
              ? 'YOUR TURN TO ANSWER'
              : 'OUT OF TURN (+5 IF PRESSED)';

          return (
            <button
              key={slot}
              type="button"
              className={`ptt-button ${isTurn ? 'your-turn' : ''} ${isTalking ? 'talking' : ''}`}
              disabled={disabled || (activeSpeaker !== null && activeSpeaker !== slot)}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onPress(slot);
              }}
              onPointerUp={() => onRelease(slot)}
              onPointerCancel={() => onRelease(slot)}
            >
              <div className="ptt-info">
                <span className="ptt-eyebrow">{eyebrow}</span>
                <span className="ptt-label">HOLD TO ANSWER: {name}</span>
              </div>
              <span className="ptt-keycap">{keyLabel}</span>
              {isTalking && (
                <div
                  className="ptt-mic-bar"
                  style={{ width: `${Math.min(100, Math.max(6, micAudioLevel * 100))}%` }}
                />
              )}
            </button>
          );
        })}
      </div>
    </footer>
  );
}
