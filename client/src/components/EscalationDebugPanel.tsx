/**
 * Escalation Test-Mode Debug Panel (`client/src/components/EscalationDebugPanel.tsx`)
 *
 * Feature:
 *   Compact floating debug overlay rendered ONLY when `?test=1` is present in the URL.
 *   Shows the current escalation tier, suspicion score, hesitation threshold, CCTV state,
 *   last `+/-` suspicion reason, and quick buttons/hints for keys `1`–`4` and `T`.
 *
 * Use cases:
 *   - Jump cleanly through all 4 escalation tiers (`10 / 30 / 60 / 90`) and skip to the
 *     final follow-up question (`T`) during demos and QA without affecting normal players.
 */

import { CONFIG } from '../../../shared/config.js';
import { getEscalationTier } from '../../../shared/escalation.js';
import type { SuspicionDeltaEvent } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface EscalationDebugPanelProps {
  suspicion: number;
  lastEvent: SuspicionDeltaEvent | null;
  onJumpSuspicion: (value: number) => void;
  onSkipToFinalQuestion: () => void;
  onJumpToBooking?: () => void;
}

/**
 * Renders the `?test=1` escalation debug panel.
 *
 * @param props - Current suspicion score, last recorded delta event, and test action callbacks.
 * @returns Compact noir debug panel JSX.
 */
export function EscalationDebugPanel({
  suspicion,
  lastEvent,
  onJumpSuspicion,
  onSkipToFinalQuestion,
  onJumpToBooking,
}: EscalationDebugPanelProps) {
  const tier = getEscalationTier(suspicion);
  logCall('EscalationDebugPanel.render', { suspicion, tierId: tier.id });

  const lastReasonText = lastEvent
    ? `${lastEvent.amount >= 0 ? '+' : ''}${lastEvent.amount} (${lastEvent.reason})`
    : 'No change yet';

  return (
    <aside className="escalation-debug-panel" aria-label="Test Mode Debug Panel">
      <div className="escalation-debug-header">
        <span className="escalation-debug-badge">TEST MODE</span>
        <span className={`escalation-debug-tier tier-${tier.id}`}>
          T{tier.tierNumber} · {tier.label.toUpperCase()}
        </span>
      </div>

      <div className="escalation-debug-row">
        <span>Suspicion:</span>
        <strong>{suspicion} / 100</strong>
        <span>Hesitation:</span>
        <strong>{Math.round(tier.hesitationMs / 1000)}s</strong>
        <span>CCTV:</span>
        <strong>{tier.cctvActive ? 'ON' : 'OFF'}</strong>
      </div>

      <div className="escalation-debug-reason">
        <span>Last Δ:</span>
        <strong>{lastReasonText}</strong>
      </div>

      <div className="escalation-debug-actions">
        {(['1', '2', '3', '4'] as const).map((key) => {
          const val = CONFIG.ESCALATION.TEST_MODE_JUMPS[key];
          return (
            <button
              key={key}
              type="button"
              className="escalation-debug-btn"
              onClick={() => onJumpSuspicion(val)}
            >
              [{key}] {val}
            </button>
          );
        })}
        <button
          type="button"
          className="escalation-debug-btn accent"
          onClick={onSkipToFinalQuestion}
        >
          [T] Final Q
        </button>
        {onJumpToBooking && (
          <button
            type="button"
            className="escalation-debug-btn accent"
            onClick={onJumpToBooking}
          >
            [M] Booking
          </button>
        )}
      </div>
    </aside>
  );
}
