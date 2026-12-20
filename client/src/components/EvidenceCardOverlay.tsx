/**
 * Polaroid Evidence Slide-In Overlay (`client/src/components/EvidenceCardOverlay.tsx`)
 *
 * Feature:
 *   When Inspector Moreau reveals an evidence item, displays an authentic noir
 *   Polaroid card that slides smoothly in for 4 seconds, then shrinks upward into
 *   the top evidence thumbnail row. Clicking dismisses early.
 *
 * Use cases:
 *   - Draw immediate visual focus when `E1`–`E5` is revealed without showing sealed placeholders.
 *   - Substitute "Suspect 1" dynamically with the active player name.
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
 * Renders the 4-second sliding Polaroid card for a newly revealed evidence item.
 *
 * @param props - Active evidence ID, suspect names, and dismiss handler.
 * @returns Polaroid evidence popup JSX or `null`.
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
    <div className="evidence-polaroid-stage" role="dialog" aria-label={`Evidence ${item.id} revealed`}>
      <div className="evidence-polaroid-popup" onClick={onDismiss} title="Click to tuck away">
        <div className="evidence-polaroid-photo">
          <div className="evidence-polaroid-stamp">EVIDENCE {item.id}</div>
          <div className="evidence-polaroid-title">{item.label}</div>
        </div>
        <div className="evidence-polaroid-caption">
          <p className="evidence-polaroid-text">&ldquo;{text}&rdquo;</p>
        </div>
      </div>
    </div>
  );
}
