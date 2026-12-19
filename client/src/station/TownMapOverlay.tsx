/**
 * Full-Screen Town Map Modal (`client/src/station/TownMapOverlay.tsx`)
 *
 * Feature:
 *   Placeholder full-screen noir town map shown when the player presses `E`
 *   in front of the Waiting Area wall map. Closeable with `E`, `Escape`, or button.
 *
 * Use cases:
 *   - Let players inspect the key Pune case locations (Kasba Peth, Shaniwar Wada, Police Station).
 *   - Pause movement cleanly while reading the map.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

interface TownMapOverlayProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Renders the full-screen placeholder Town Map overlay.
 *
 * @param props - Open state flag and close callback.
 * @returns Modal overlay JSX or null when closed.
 */
export function TownMapOverlay({ open, onClose }: TownMapOverlayProps) {
  if (!open) {
    return null;
  }

  logCall('TownMapOverlay.render', { open });

  return (
    <div className="town-map-backdrop" role="dialog" aria-modal="true" aria-label="Town Map">
      <div className="town-map-modal">
        <div className="town-map-header">
          <div>
            <div className="town-map-eyebrow">PUNE CENTRAL PRECINCT · CASE {CONFIG.CASE_FILE.id}</div>
            <h2 className="town-map-title">TOWN MAP</h2>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close [E / ESC]
          </button>
        </div>

        <div className="town-map-canvas">
          <svg viewBox="0 0 800 420" width="100%" height="100%" role="img" aria-label="Placeholder town map">
            <rect width="800" height="420" fill="#121721" />
            <g stroke="rgba(242,239,230,0.08)" strokeWidth="1">
              {[80, 160, 240, 320, 400, 480, 560, 640, 720].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="420" />
              ))}
              {[70, 140, 210, 280, 350].map((y) => (
                <line key={y} x1="0" y1={y} x2="800" y2={y} />
              ))}
            </g>

            {/* Stylized arterial roads */}
            <path d="M 60 330 Q 380 280 740 120" stroke="rgba(201,206,216,0.28)" strokeWidth="8" fill="none" />
            <path d="M 190 50 L 420 380" stroke="rgba(201,206,216,0.2)" strokeWidth="6" fill="none" />
            <path d="M 540 50 L 470 380" stroke="rgba(201,206,216,0.2)" strokeWidth="6" fill="none" />

            {/* Case Locations */}
            <g transform="translate(260, 265)">
              <circle r="10" fill="#E5484D" />
              <circle r="20" fill="none" stroke="#E5484D" strokeWidth="2" />
              <text x="0" y="38" textAnchor="middle" fill="#F2EFE6" fontSize="14" fontFamily="Special Elite, monospace">
                KASBA PETH PANDAL
              </text>
              <text x="0" y="56" textAnchor="middle" fill="#E5484D" fontSize="11" fontFamily="Special Elite, monospace">
                (Crime Scene · 8:45–10 PM)
              </text>
            </g>

            <g transform="translate(455, 195)">
              <circle r="10" fill="#F2B33D" />
              <circle r="20" fill="none" stroke="#F2B33D" strokeWidth="2" />
              <text x="0" y="38" textAnchor="middle" fill="#F2EFE6" fontSize="14" fontFamily="Special Elite, monospace">
                SHANIWAR WADA
              </text>
            </g>

            <g transform="translate(615, 290)">
              <circle r="10" fill="#F2EFE6" />
              <circle r="20" fill="none" stroke="#F2EFE6" strokeWidth="2" />
              <text x="0" y="38" textAnchor="middle" fill="#F2EFE6" fontSize="14" fontFamily="Special Elite, monospace">
                POLICE STATION (YOU)
              </text>
            </g>
          </svg>
        </div>

        <p className="town-map-footer">
          Placeholder precinct map — press <strong>E</strong> or <strong>ESC</strong> to close.
        </p>
      </div>
    </div>
  );
}
