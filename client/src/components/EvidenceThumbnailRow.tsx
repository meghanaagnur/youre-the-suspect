/**
 * Revealed Evidence Polaroid Thumbnail Row (`client/src/components/EvidenceThumbnailRow.tsx`)
 *
 * Feature:
 *   Displays a sleek horizontal strip of miniature Polaroid thumbnails along the top
 *   of the interrogation screen strictly for evidence items Moreau has already revealed.
 *   Sealed evidence is NEVER shown. Hovering or focusing any thumbnail pops open a
 *   clean Polaroid preview so the player can re-read the clue anytime.
 *
 * Use cases:
 *   - Keep revealed clues (`E1`–`E5`) accessible without cluttering the 3D scene.
 *   - Pair with `EvidenceCardOverlay`'s 4-second slide-in animation.
 */

import { useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { EvidenceId, SuspectsPair } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface EvidenceThumbnailRowProps {
  revealedEvidence: EvidenceId[];
  suspects: SuspectsPair;
}

/**
 * Renders revealed evidence items as mini Polaroid thumbnails with hover-to-read popovers.
 * Returns `null` when no evidence has been revealed yet.
 *
 * @param props - Array of revealed `EvidenceId`s and suspect names for text substitution.
 * @returns Evidence thumbnail strip JSX or `null`.
 */
export function EvidenceThumbnailRow({
  revealedEvidence,
  suspects,
}: EvidenceThumbnailRowProps) {
  const [hoveredId, setHoveredId] = useState<EvidenceId | null>(null);

  if (revealedEvidence.length === 0) {
    return null;
  }

  logCall('EvidenceThumbnailRow.render', {
    revealedCount: revealedEvidence.length,
    hoveredId,
  });

  return (
    <div className="evidence-thumb-row" aria-label="Revealed evidence">
      {revealedEvidence.map((id) => {
        const item = CONFIG.CASE_FILE.evidence.find((e) => e.id === id);
        if (!item) return null;
        const text = item.text.replace('Suspect 1', suspects.suspect1);
        const isHovered = hoveredId === id;

        return (
          <div
            key={id}
            className="evidence-thumb-wrap"
            onMouseEnter={() => setHoveredId(id)}
            onMouseLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
          >
            <button
              type="button"
              className={`evidence-polaroid-thumb ${isHovered ? 'active' : ''}`}
              onFocus={() => setHoveredId(id)}
              onBlur={() => setHoveredId((prev) => (prev === id ? null : prev))}
              aria-label={`Evidence ${item.id}: ${item.label}`}
            >
              <span className="evidence-thumb-photo">
                <span className="evidence-thumb-code">{item.id}</span>
              </span>
              <span className="evidence-thumb-caption">{item.label}</span>
            </button>

            {isHovered && (
              <div className="evidence-thumb-popover" role="tooltip">
                <div className="evidence-thumb-popover-photo">
                  <span className="evidence-thumb-popover-stamp">EVIDENCE {item.id}</span>
                  <span className="evidence-thumb-popover-title">{item.label}</span>
                </div>
                <p className="evidence-thumb-popover-text">&ldquo;{text}&rdquo;</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
