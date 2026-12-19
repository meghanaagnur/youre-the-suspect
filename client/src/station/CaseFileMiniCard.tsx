/**
 * Compact Expandable Case File Card (`client/src/station/CaseFileMiniCard.tsx`)
 *
 * Feature:
 *   Small noir case-file card pinned in the top-left corner of the Hall, replacing
 *   the full-screen text briefing page. Press `C` (or click) to expand/collapse the
 *   full Musée Lumière case dossier and private heist reminder.
 *
 * Use cases:
 *   - Keep the 3D Hall bench scene immediately visible on game start.
 *   - Let players toggle the full case facts anytime outside interrogation with `C`.
 */

import { CONFIG } from '../../../shared/config.js';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

interface CaseFileMiniCardProps {
  expanded: boolean;
  onToggle: () => void;
}

/**
 * Renders the top-left compact Case File card expandable with `C` or click.
 *
 * @param props - Expanded state flag and toggle handler.
 * @returns Compact or expanded Case File card JSX.
 */
export function CaseFileMiniCard({ expanded, onToggle }: CaseFileMiniCardProps) {
  logCall('CaseFileMiniCard.render', { expanded });

  return (
    <aside
      className={`case-file-mini-card ${expanded ? 'expanded' : ''}`}
      aria-label="Case File Summary"
    >
      <button
        type="button"
        className="case-file-mini-header"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <div className="case-file-mini-titles">
          <span className="case-file-mini-code">CASE {CONFIG.CASE_FILE.id}</span>
          <span className="case-file-mini-name">{CONFIG.CASE_FILE.title}</span>
        </div>
        <span className="case-file-mini-toggle">{expanded ? '[C] Hide' : '[C] Expand'}</span>
      </button>

      {!expanded ? (
        <p className="case-file-mini-teaser">
          Musée Lumière, Paris · 23:10 forgery spotted · Press <strong>C</strong> for full file.
        </p>
      ) : (
        <div className="case-file-mini-body">
          <div className="case-file-mini-meta">
            {CONFIG.CASE_FILE.location} · {CONFIG.CASE_FILE.timeWindow}
          </div>
          <p className="case-file-mini-summary">{CONFIG.CASE_FILE.summary}</p>
          <div className="case-file-mini-secret">
            <span className="case-file-mini-secret-tag">PRIVATE · DO NOT TELL MOREAU</span>
            <p>{STORY_CASE.roles.playerSecret}</p>
          </div>
        </div>
      )}
    </aside>
  );
}
