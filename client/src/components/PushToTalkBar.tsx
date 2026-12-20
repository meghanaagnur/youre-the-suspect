/**
 * Compact Push-to-Talk Hint (`client/src/components/PushToTalkBar.tsx`)
 *
 * Feature:
 *   Clean single-player bottom-left Push-to-Talk hint replacing the legacy two-player
 *   button bar. Shows a tactile `SPACE` key cap + `"hold to answer"` + glowing mic dot
 *   while held, plus a slim inline hesitation countdown chip when active.
 *
 * Use cases:
 *   - Keep the bottom of the 3D interrogation scene uncluttered and cinematic.
 *   - Support both holding the `Space` key and pressing/holding the pill directly.
 */

import { CONFIG } from '../../../shared/config.js';
import type { SuspectSlot } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface PushToTalkBarProps {
  activeSpeaker: SuspectSlot | null;
  disabled: boolean;
  micAudioLevel: number;
  hesitationSecondsLeft: number | null;
  onPress: (slot: SuspectSlot) => void;
  onRelease: (slot: SuspectSlot) => void;
}

/**
 * Renders the compact bottom-left `[SPACE] hold to answer` indicator pill.
 *
 * @param props - Speaker state, disabled flag, mic RMS level, hesitation seconds, and callbacks.
 * @returns Compact PTT control JSX.
 */
export function PushToTalkBar({
  activeSpeaker,
  disabled,
  micAudioLevel,
  hesitationSecondsLeft,
  onPress,
  onRelease,
}: PushToTalkBarProps) {
  logCall('PushToTalkBar.render', {
    isTalking: activeSpeaker !== null,
    disabled,
    hesitationSecondsLeft,
  });

  const isTalking = activeSpeaker !== null;
  const isUrgentHesitation =
    hesitationSecondsLeft !== null &&
    hesitationSecondsLeft <= CONFIG.GAME_RULES.HESITATION_WARNING_SECONDS;

  const micGlowScale = isTalking ? 1 + Math.min(0.65, micAudioLevel * 1.4) : 1;

  return (
    <footer className="ptt-compact-footer" aria-label="Push to talk hint">
      <button
        type="button"
        className={`ptt-compact-hint ${isTalking ? 'talking' : ''}`}
        disabled={disabled}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          onPress('suspect1');
        }}
        onPointerUp={(e) => {
          e.currentTarget.blur();
          onRelease('suspect1');
        }}
        onPointerCancel={(e) => {
          e.currentTarget.blur();
          onRelease('suspect1');
        }}
      >
        <span
          className={`ptt-mic-dot ${isTalking ? 'live' : ''}`}
          style={{ transform: `scale(${micGlowScale})` }}
          aria-hidden="true"
        />
        <span className="ptt-compact-keycap">SPACE</span>
        <span className="ptt-compact-label">
          {isTalking ? 'listening…' : 'hold to answer'}
        </span>
      </button>

      {!isTalking && hesitationSecondsLeft !== null && (
        <span className={`ptt-hesitation-chip ${isUrgentHesitation ? 'urgent' : ''}`}>
          {hesitationSecondsLeft}s
        </span>
      )}
    </footer>
  );
}
