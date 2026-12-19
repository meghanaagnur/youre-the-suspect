/**
 * Proximity Eavesdrop Subtitles (`client/src/station/EavesdropSubtitles.tsx`)
 *
 * Feature:
 *   Renders muffled-looking bottom subtitles when the player stands near the
 *   Interrogation Room door, fading smoothly by distance from central config
 *   and pulsing amber during the 6-second glass-knock window.
 *
 * Use cases:
 *   - Full opacity inside `CONFIG.EAVESDROP.FULL_OPACITY_DISTANCE` (2.5 m) of the door.
 *   - Smooth fade out between `2.5 m` and `CONFIG.EAVESDROP.FADE_OUT_DISTANCE` (4.0 m).
 *   - Hidden completely beyond `4.0 m` (zero spoken sound passes through the glass wall).
 */

import { CONFIG } from '../../../shared/config.js';
import type { ActiveSubtitleLine } from './useEavesdropScene.js';

interface EavesdropSubtitlesProps {
  line: ActiveSubtitleLine | null;
  distanceToDoor: number;
  visible: boolean;
}

/**
 * Computes subtitle opacity from distance to the Interrogation Room door using central config radii.
 *
 * @param distance - Horizontal distance (meters) from the player to the door.
 * @returns Opacity clamped in `[0, 1]`.
 */
export function computeEavesdropOpacity(distance: number): number {
  const fullDist = CONFIG.EAVESDROP.FULL_OPACITY_DISTANCE;
  const fadeDist = CONFIG.EAVESDROP.FADE_OUT_DISTANCE;
  if (distance <= fullDist) return 1;
  if (distance >= fadeDist) return 0;
  return 1 - (distance - fullDist) / (fadeDist - fullDist);
}

/**
 * Renders proximity-faded, slightly muffled eavesdrop subtitles at the bottom of the screen.
 *
 * @param props - Current active line, player distance to the door, and visibility flag.
 * @returns Eavesdrop subtitle overlay JSX or null when out of earshot/inactive.
 */
export function EavesdropSubtitles({
  line,
  distanceToDoor,
  visible,
}: EavesdropSubtitlesProps) {
  if (!visible || !line) {
    return null;
  }

  const isSfx = line.speaker === 'SFX';
  // Brief `*knock*` feedback stays visible right at the glass; all speech requires standing by the door.
  const opacity = isSfx ? 1 : computeEavesdropOpacity(distanceToDoor);
  if (opacity <= 0.02) {
    return null;
  }

  const blurPx = ((1 - opacity) * 1.4).toFixed(2);

  return (
    <div
      className={`eavesdrop-subtitle-wrap ${line.isKnockWindow ? 'knock-window' : ''}`}
      style={{
        opacity,
        filter: opacity < 0.99 ? `blur(${blurPx}px)` : undefined,
      }}
      role="status"
      aria-live="polite"
    >
      <div className={`eavesdrop-subtitle-box ${isSfx ? 'sfx' : ''}`}>
        {isSfx ? (
          <span className="eavesdrop-sfx">{line.text}</span>
        ) : (
          <>
            <span
              className={`eavesdrop-speaker ${line.speaker === 'INSPECTOR' ? 'inspector' : 'rohan'}`}
            >
              {line.speaker}:
            </span>
            <span className="eavesdrop-text">{line.text}</span>
          </>
        )}
        {line.isKnockWindow && (
          <span className="eavesdrop-knock-hint">KNOCK ON GLASS NOW</span>
        )}
      </div>
    </div>
  );
}
