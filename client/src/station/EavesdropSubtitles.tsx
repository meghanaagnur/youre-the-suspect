/**
 * Proximity Eavesdrop Subtitles (`client/src/station/EavesdropSubtitles.tsx`)
 *
 * Feature:
 *   Renders muffled-looking bottom subtitles synchronized with eavesdrop TTS audio
 *   when the player is within `4 m` of the 6 m glass wall or seated on the bench,
 *   fading smoothly by distance from central config and pulsing amber during the
 *   glass-knock window.
 *
 * Use cases:
 *   - Full opacity inside `CONFIG.EAVESDROP.FULL_OPACITY_DISTANCE` (1.0 m) of the glass.
 *   - Smooth fade out between `1.0 m` and `CONFIG.EAVESDROP.FADE_OUT_DISTANCE` (4.0 m).
 *   - Hidden completely beyond `4.0 m` (except fixed readable opacity on the bench).
 */

import { CONFIG } from '../../../shared/config.js';
import type { ActiveSubtitleLine } from './useEavesdropScene.js';

interface EavesdropSubtitlesProps {
  line: ActiveSubtitleLine | null;
  distanceToDoor: number;
  visible: boolean;
  isSeatedOnBench?: boolean;
}

/**
 * Computes subtitle opacity from distance to the glass wall (or fixed opacity on the bench)
 * using central config radii aligned with eavesdrop audio attenuation.
 *
 * @param distance - Horizontal distance (meters) from the player to the glass wall.
 * @param isSeatedOnBench - True while seated in the "Sit and watch" bench view.
 * @returns Opacity clamped in `[0, 1]`.
 */
export function computeEavesdropOpacity(distance: number, isSeatedOnBench = false): number {
  if (isSeatedOnBench) return CONFIG.EAVESDROP.BENCH_SUBTITLE_OPACITY;
  const fullDist = CONFIG.EAVESDROP.FULL_OPACITY_DISTANCE;
  const fadeDist = CONFIG.EAVESDROP.FADE_OUT_DISTANCE;
  if (distance <= fullDist) return 1;
  if (distance >= fadeDist) return 0;
  return 1 - (distance - fullDist) / (fadeDist - fullDist);
}

/**
 * Renders proximity-faded, slightly muffled eavesdrop subtitles at the bottom of the screen.
 *
 * @param props - Current active line, player distance to the glass, visibility flag, and bench state.
 * @returns Eavesdrop subtitle overlay JSX or null when out of earshot/inactive.
 */
export function EavesdropSubtitles({
  line,
  distanceToDoor,
  visible,
  isSeatedOnBench = false,
}: EavesdropSubtitlesProps) {
  if (!visible || !line) {
    return null;
  }

  const isSfx = line.speaker === 'SFX';
  // Brief `*knock*` feedback stays visible right at the glass; speech matches the 1 m..4 m / bench range.
  const opacity = isSfx ? 1 : computeEavesdropOpacity(distanceToDoor, isSeatedOnBench);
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
