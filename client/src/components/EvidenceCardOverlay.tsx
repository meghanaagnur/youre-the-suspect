/**
 * Top-Centre Evidence Reveal Overlay (`client/src/components/EvidenceCardOverlay.tsx`)
 *
 * Feature:
 *   Displays the newly revealed evidence exhibit (`E1`–`E5`) in a large top-centre
 *   card (`max-width: 520px`, never overlapping the bottom-right notebook or right
 *   suspicion meter). Stays up for `6 s` OR until Moreau stops talking (after ≥ 2.5 s).
 *   Also supports clicking or pressing `Esc` to close early.
 *
 * Use cases:
 *   - Present crisp dot-matrix logs, cellar sheets, carbon slips, and static blocky
 *     photographs with witness cards during live interrogation.
 */

import { useEffect, useRef } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { EvidenceId, SuspectsPair } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';
import { EvidenceDocumentVisual } from './EvidenceDocumentVisual.js';

interface EvidenceCardOverlayProps {
  evidenceId: EvidenceId | null;
  suspects: SuspectsPair;
  isInspectorSpeaking?: boolean;
  onDismiss: () => void;
}

/**
 * Renders the large top-centre reveal frame for a newly revealed or opened evidence item.
 *
 * @param props - Active evidence ID, suspect names, optional inspector speaking flag, and dismiss callback.
 * @returns Evidence reveal overlay JSX or `null`.
 */
export function EvidenceCardOverlay({
  evidenceId,
  suspects,
  isInspectorSpeaking = false,
  onDismiss,
}: EvidenceCardOverlayProps) {
  const openedAtRef = useRef<number>(0);
  const sawSpeakingRef = useRef(false);

  useEffect(() => {
    if (!evidenceId) return;
    openedAtRef.current = Date.now();
    sawSpeakingRef.current = isInspectorSpeaking;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'Escape') {
        event.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [evidenceId, onDismiss]);

  useEffect(() => {
    if (!evidenceId) return;
    if (isInspectorSpeaking) {
      sawSpeakingRef.current = true;
      return;
    }
    if (sawSpeakingRef.current) {
      const elapsed = Date.now() - openedAtRef.current;
      const delay = Math.max(0, 2500 - elapsed);
      const timer = window.setTimeout(() => onDismiss(), delay);
      return () => window.clearTimeout(timer);
    }
  }, [evidenceId, isInspectorSpeaking, onDismiss]);

  if (!evidenceId) {
    return null;
  }

  const item = CONFIG.CASE_FILE.evidence.find((e) => e.id === evidenceId);
  if (!item) {
    return null;
  }

  logCall('EvidenceCardOverlay.render', { evidenceId });

  return (
    <div
      className="ev-reveal-stage"
      role="dialog"
      aria-label={`Evidence ${item.id} revealed`}
    >
      <div
        key={item.id}
        className="ev-reveal-card"
        onClick={onDismiss}
        title="Click or press Esc to close"
      >
        <div className="ev-reveal-header">
          <div className="ev-reveal-badge-row">
            <span className="ev-reveal-stamp">EVIDENCE {item.id}</span>
            <span className="ev-reveal-title">{item.label}</span>
          </div>
          <span className="ev-reveal-close-hint">[ESC] Close</span>
        </div>

        <EvidenceDocumentVisual
          evidenceId={item.id as EvidenceId}
          playerName={suspects.suspect1}
        />
      </div>
    </div>
  );
}
