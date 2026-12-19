/**
 * Dramatic Evidence Card Overlay (`client/src/components/EvidenceCardOverlay.tsx`)
 *
 * Feature:
 *   Displays a stamped dossier evidence card with slam animation whenever
 *   Inspector Deshmukh calls `reveal_evidence(evidence_id)`.
 *
 * Use cases:
 *   - Focus both suspects' attention when new evidence (E1, E2, or E3) hits the table.
 *   - Replace generic "Suspect 1" text dynamically with the actual player name.
 */

import { CONFIG } from '../../../shared/config.js';
import type { EvidenceId, SuspectsPair } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface EvidenceCardOverlayProps {
  evidenceId: EvidenceId | null;
  suspects: SuspectsPair;
  onDismiss: () => void;
}

/**
 * Renders the dramatic modal overlay for a newly revealed evidence item.
 *
 * @param props - Active evidence ID, suspect names, and dismiss handler.
 * @returns Evidence card overlay JSX or null when no card is active.
 */
export function EvidenceCardOverlay({
  evidenceId,
  suspects,
  onDismiss,
}: EvidenceCardOverlayProps) {
  if (!evidenceId) {
    return null;
  }

  const item = CONFIG.CASE_FILE.evidence.find((e) => e.id === evidenceId);
  if (!item) {
    return null;
  }

  logCall('EvidenceCardOverlay.render', { evidenceId });
  const text = item.text.replace('Suspect 1', suspects.suspect1);

  return (
    <div className="evidence-overlay" role="dialog" aria-modal="true" onClick={onDismiss}>
      <div className="evidence-card" onClick={(e) => e.stopPropagation()}>
        <div className="evidence-stamp">EVIDENCE {item.id} UNSEALED</div>
        <h3 className="evidence-card-title">{item.label}</h3>
        <p className="evidence-card-text">&ldquo;{text}&rdquo;</p>
        <div className="evidence-card-actions">
          <button type="button" className="btn-secondary" onClick={onDismiss}>
            Acknowledge
          </button>
        </div>
      </div>
    </div>
  );
}
