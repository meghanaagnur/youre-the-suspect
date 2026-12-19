/**
 * Proximity Eavesdrop Subtitles (`client/src/station/EavesdropSubtitles.tsx`)
 *
 * Feature:
 *   Renders muffled-looking bottom subtitles when the player stands near
 *   Interrogation Room 01 door, fading smoothly by distance from central config
 *   and pulsing amber during the 6-second knock window.
 *
 * Use cases:
 *   - Full opacity inside `CONFIG.EAVESDROP.FULL_OPACITY_DISTANCE` (2.5 m).
 *   - Smooth fade out between `2.5 m` and `CONFIG.EAVESDROP.FADE_OUT_DISTANCE` (4.0 m).
 *   - Hidden completely beyond `4.0 m` while Rohan's scene keeps playing underneath.
 */

import { CONFIG } from '../../../shared/config.js';
import type { ActiveSubtitleLine } from './useEavesdropScene.js';

interface EavesdropSubtitlesProps {
  line: ActiveSubtitleLine | null;
  distanceToDoor01: number;
  visible: boolean;
}

/**
 * Computes subtitle opacity from distance to Door 01 using central config radii.
 *
 * @param distance - Horizontal distance (meters) from the player to Door 01.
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
 * @param props - Current active line, player distance to Door 01, and visibility flag.
 * @returns Eavesdrop subtitle overlay JSX or null when out of earshot/inactive.
 */
export function EavesdropSubtitles({
  line,
  distanceToDoor01,
  visible,
}: EavesdropSubtitlesProps) {
  if (!visible || !line) {
    return null;
  }

  const opacity = computeEavesdropOpacity(distanceToDoor01);
  if (opacity <= 0.02) {
    return null;
  }

  const blurPx = ((1 - opacity) * 1.4).toFixed(2);
  const isSfx = line.speaker === 'SFX';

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
            <span className={`eavesdrop-speaker ${line.speaker === 'INSPECTOR' ? 'inspector' : 'rohan'}`}>
              {line.speaker}:
            </span>
            <span className="eavesdrop-text">{line.text}</span>
          </>
        )}
        {line.isKnockWindow && (
          <span className="eavesdrop-knock-hint">[E] KNOCK NOW</span>
        )}
      </div>
    </div>
  );
}
