/**
 * Revealed Evidence Thumbnail Row (`client/src/components/EvidenceThumbnailRow.tsx`)
 *
 * Feature:
 *   Displays miniature thumbnails below `CAM 02` strictly for revealed evidence items.
 *   Sealed evidence is NEVER shown. Clicking any thumbnail opens its full document /
 *   photo + witness card large in the top-centre modal (`Esc` or click closes).
 *
 * Use cases:
 *   - Let players inspect keycard logs, CCTV stills, cellar sheets, terrace photos,
 *     and delivery slips at any point during questioning.
 */

import { CONFIG } from '../../../shared/config.js';
import type { EvidenceId, SuspectsPair } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface EvidenceThumbnailRowProps {
  revealedEvidence: EvidenceId[];
  suspects: SuspectsPair;
  activeId?: EvidenceId | null;
  onSelectEvidence?: (id: EvidenceId) => void;
}

/** Static preview thumbnail image paths for photographic clues. */
const THUMB_IMAGES: Partial<Record<EvidenceId, string>> = {
  E2: '/evidence/e2.png',
  E4: '/evidence/e4.png',
};

/**
 * Renders revealed evidence thumbnails directly under `CAM 02`.
 *
 * @param props - Array of revealed `EvidenceId`s, active opened ID, and click handler.
 * @returns Evidence thumbnail strip JSX or `null`.
 */
export function EvidenceThumbnailRow({
  revealedEvidence,
  activeId = null,
  onSelectEvidence,
}: EvidenceThumbnailRowProps) {
  if (revealedEvidence.length === 0) {
    return null;
  }

  logCall('EvidenceThumbnailRow.render', {
    revealedCount: revealedEvidence.length,
    activeId,
  });

  return (
    <div className="evidence-thumb-row" aria-label="Revealed evidence">
      {revealedEvidence.map((id) => {
        const item = CONFIG.CASE_FILE.evidence.find((e) => e.id === id);
        if (!item) return null;
        const thumbImg = THUMB_IMAGES[id];
        const isActive = activeId === id;

        return (
          <div key={id} className="evidence-thumb-wrap">
            <button
              type="button"
              className={`evidence-polaroid-thumb ${isActive ? 'active' : ''}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectEvidence?.(id);
              }}
              title={`Open ${item.id}: ${item.label}`}
              aria-label={`Open evidence ${item.id}: ${item.label}`}
            >
              <span className="evidence-thumb-photo">
                {thumbImg ? (
                  <img src={thumbImg} alt="" />
                ) : (
                  <span className="evidence-thumb-code">{item.id}</span>
                )}
              </span>
              <span className="evidence-thumb-caption">{item.id} · {item.label}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
