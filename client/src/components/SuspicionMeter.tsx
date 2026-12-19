/**
 * Vertical Suspicion Meter Component (`client/src/components/SuspicionMeter.tsx`)
 *
 * Feature:
 *   Displays the shared 0–100 suspicion score as a vertical amber-to-red bar
 *   with animated jumps, threshold marker at 70, and transient reason badges.
 *
 * Use cases:
 *   - Communicate escalating danger (`+5 interrupted`, `+5 hesitated`, `+20 contradiction`).
 *   - Highlight the 70+ "WALK FREE (BARELY)" zone and 100 "ARRESTED" limit.
 */

import { CONFIG } from '../../../shared/config.js';
import { getEscalationTier } from '../../../shared/escalation.js';
import type { SuspicionDeltaEvent } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface SuspicionMeterProps {
  suspicion: number;
  lastEvent: SuspicionDeltaEvent | null;
}

/**
 * Renders the vertical shared suspicion meter on the right side of the room.
 *
 * @param props - Current suspicion value (`0–100`) and latest delta notification event.
 * @returns Suspicion meter panel JSX.
 */
export function SuspicionMeter({ suspicion, lastEvent }: SuspicionMeterProps) {
  logCall('SuspicionMeter.render', {
    suspicion,
    hasDeltaEvent: Boolean(lastEvent),
  });

  const tier = getEscalationTier(suspicion);
  const isHigh = suspicion >= CONFIG.GAME_RULES.BARELY_WALK_FREE_MIN;
  const formattedDelta =
    lastEvent && lastEvent.amount >= 0
      ? `+${lastEvent.amount} ${lastEvent.reason}`
      : lastEvent
        ? `${lastEvent.amount} ${lastEvent.reason}`
        : null;

  return (
    <aside className="meter-panel" aria-label="Shared Suspicion Meter">
      {formattedDelta && lastEvent && (
        <div
          key={lastEvent.id}
          className={`delta-toast ${lastEvent.amount < 0 ? 'cool' : ''}`}
          role="status"
        >
          {formattedDelta}
        </div>
      )}

      <div className="meter-label">Suspicion</div>
      <div
        key={`score-${suspicion}`}
        className={`meter-score ${isHigh ? 'high' : ''} ${lastEvent ? 'bump' : ''}`}
      >
        {suspicion}
      </div>
      <div className={`meter-tier-tag tier-${tier.id}`}>{tier.label}</div>

      <div
        className="meter-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={CONFIG.GAME_RULES.MAX_SUSPICION}
        aria-valuenow={suspicion}
      >
        <div className="meter-fill" style={{ height: `${suspicion}%` }} />
        <div className="meter-marker-70" title="70 — Walk Free (Barely) threshold" />
      </div>

      <div className="meter-marker-tag">70 WARN · 100 ARREST</div>
    </aside>
  );
}
