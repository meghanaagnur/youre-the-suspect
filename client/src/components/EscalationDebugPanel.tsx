/**
 * Escalation Test-Mode Debug Panel (`client/src/components/EscalationDebugPanel.tsx`)
 *
 * Feature:
 *   Compact top-right debug overlay rendered ONLY when `?test=1` is present in the URL.
 *   Starts collapsed to a single slim bar directly beneath the top-right action buttons;
 *   press `H` (or click the bar) to expand/hide full suspicion controls (`1`–`4`, `T`, `M`, `W`).
 *
 * Use cases:
 *   - Jump cleanly through all 4 escalation tiers (`10 / 30 / 60 / 90`), final question (`T`),
 *     booking arrest sequence (`M`), and walk-free ending (`W`) without cluttering the scene.
 */

import { useEffect, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { getEscalationTier } from '../../../shared/escalation.js';
import type { EvidenceId, SuspicionDeltaEvent } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface EscalationDebugPanelProps {
  suspicion: number;
  lastEvent: SuspicionDeltaEvent | null;
  onJumpSuspicion: (value: number) => void;
  onSkipToFinalQuestion: () => void;
  onJumpToBooking?: () => void;
  onJumpToWalkFree?: () => void;
  onCycleEvidence?: () => void;
  onRevealEvidence?: (id: EvidenceId) => void;
}

/**
 * Renders the collapsible top-right `?test=1` escalation debug panel.
 *
 * @param props - Current suspicion score, last recorded delta event, and test action callbacks.
 * @returns Collapsible compact debug panel JSX.
 */
export function EscalationDebugPanel({
  suspicion,
  lastEvent,
  onJumpSuspicion,
  onSkipToFinalQuestion,
  onJumpToBooking,
  onJumpToWalkFree,
  onCycleEvidence,
  onRevealEvidence,
}: EscalationDebugPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const tier = getEscalationTier(suspicion);
  logCall('EscalationDebugPanel.render', { suspicion, tierId: tier.id, expanded });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.code !== 'KeyH') return;
      if (event.target instanceof HTMLElement) {
        const tag = event.target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || event.target.isContentEditable) {
          return;
        }
      }
      event.preventDefault();
      setExpanded((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const lastReasonText = lastEvent
    ? `${lastEvent.amount >= 0 ? '+' : ''}${lastEvent.amount} (${lastEvent.reason})`
    : 'No change yet';

  return (
    <aside
      className={`escalation-debug-panel top-right ${expanded ? 'expanded' : 'collapsed'}`}
      aria-label="Test Mode Debug Panel"
    >
      <button
        type="button"
        className="escalation-debug-toggle"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
      >
        <span className="escalation-debug-badge">TEST</span>
        <span className={`escalation-debug-tier tier-${tier.id}`}>
          T{tier.tierNumber} · {suspicion}
        </span>
        <span className="escalation-debug-hint">[H] {expanded ? 'Hide' : 'Expand'}</span>
      </button>

      {expanded && (
        <div className="escalation-debug-body">
          <div className="escalation-debug-row">
            <span>Tier:</span>
            <strong>{tier.label}</strong>
            <span>Hesit:</span>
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
                [M] Arrest
              </button>
            )}
            {onJumpToWalkFree && (
              <button
                type="button"
                className="escalation-debug-btn"
                onClick={onJumpToWalkFree}
              >
                [W] Walk Free
              </button>
            )}
            {onCycleEvidence && (
              <button
                type="button"
                className="escalation-debug-btn"
                onClick={onCycleEvidence}
              >
                [E] Next Clue
              </button>
            )}
            {onRevealEvidence &&
              (['5', '6', '7', '8', '9'] as const).map((key) => {
                const evId = CONFIG.ESCALATION.TEST_MODE_EVIDENCE_KEYS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className="escalation-debug-btn"
                    onClick={() => onRevealEvidence(evId)}
                  >
                    [{key}] {evId}
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </aside>
  );
}
