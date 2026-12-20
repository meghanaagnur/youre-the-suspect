/**
 * Slim Vertical Suspicion Meter (`client/src/components/SuspicionMeter.tsx`)
 *
 * Feature:
 *   Slim right-side 0–100 vertical suspicion bar with zero overlapping text,
 *   clean `100` / `70` markers, and transient delta reason toasts floating cleanly
 *   to the left of the bar.
 *
 * Use cases:
 *   - Keep the right edge tidy so the handcuffs and case status tag remain primary signals.
 *   - Show instant visual jumps on contradictions, hesitation, vouching, and Inspector judgement.
 */

import { CONFIG } from '../../../shared/config.js';
import type { SuspicionDeltaEvent } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface SuspicionMeterProps {
  suspicion: number;
  lastEvent: SuspicionDeltaEvent | null;
}

/**
 * Renders the slimmer right-hand vertical suspicion bar.
 *
 * @param props - Current suspicion score (`0–100`) and latest delta toast event.
 * @returns Slim suspicion meter panel JSX.
 */
export function SuspicionMeter({ suspicion, lastEvent }: SuspicionMeterProps) {
  logCall('SuspicionMeter.render', {
    suspicion,
    hasDeltaEvent: Boolean(lastEvent),
  });

  const isHigh = suspicion >= CONFIG.GAME_RULES.BARELY_WALK_FREE_MIN;
  const formattedDelta =
    lastEvent && lastEvent.amount >= 0
      ? `+${lastEvent.amount} ${lastEvent.reason}`
      : lastEvent
        ? `${lastEvent.amount} ${lastEvent.reason}`
        : null;

  return (
    <aside className="meter-panel slim" aria-label="Suspicion Meter">
      {formattedDelta && lastEvent && (
        <div
          key={lastEvent.id}
          className={`delta-toast ${lastEvent.amount < 0 ? 'cool' : ''}`}
          role="status"
        >
          {formattedDelta}
        </div>
      )}

      <div
        key={`score-${suspicion}`}
        className={`meter-score slim ${isHigh ? 'high' : ''} ${lastEvent ? 'bump' : ''}`}
      >
        {suspicion}
      </div>

      <div className="meter-track-wrap">
        <span className="meter-tick meter-tick-100">100</span>
        <span className="meter-tick meter-tick-70">70</span>
        <div
          className="meter-track slim"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={CONFIG.GAME_RULES.MAX_SUSPICION}
          aria-valuenow={suspicion}
        >
          <div className="meter-fill" style={{ height: `${suspicion}%` }} />
          <div className="meter-marker-70" title="70 — Arrest threshold" />
        </div>
      </div>
    </aside>
  );
}
