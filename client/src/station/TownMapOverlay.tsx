/**
 * Full-Screen Noir Paper Town Map Modal (`client/src/station/TownMapOverlay.tsx`)
 *
 * Feature:
 *   Full-screen aged dark noir paper map rendering all 4 mystery locations from
 *   `/story/case.ts`, dashed walking routes between them, and walking time badges
 *   in minutes. Opens via `[E] Study the map` at the wall OR `M` anywhere outside
 *   the interrogation.
 *
 * Use cases:
 *   - Let the player cross-check Rohan's chai-stall claim (8 min walk from pandal!).
 *   - Close cleanly with `M`, `E`, `Esc`, or the Close button.
 */

import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

interface TownMapOverlayProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Renders the full-screen noir paper Town Map modal populated from `STORY_CASE`.
 *
 * @param props - Open state flag and close handler.
 * @returns Full-screen map modal JSX or null when closed.
 */
export function TownMapOverlay({ open, onClose }: TownMapOverlayProps) {
  if (!open) {
    return null;
  }

  logCall('TownMapOverlay.render', { open });

  const locationMap = new Map(STORY_CASE.locations.map((loc) => [loc.id, loc]));

  return (
    <div className="town-map-backdrop" role="dialog" aria-modal="true" aria-label="Town Map">
      <div className="town-map-modal paper-map">
        <div className="town-map-header">
          <div>
            <div className="town-map-eyebrow">
              {STORY_CASE.crime.location.toUpperCase()} · CASE {STORY_CASE.crime.id}
            </div>
            <h2 className="town-map-title">TOWN MAP</h2>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close [M / E / ESC]
          </button>
        </div>

        <div className="town-map-canvas">
          <svg
            viewBox="0 0 800 420"
            width="100%"
            height="100%"
            role="img"
            aria-label="Town map showing 4 locations and walking times"
          >
            {/* Dark aged paper background */}
            <defs>
              <radialGradient id="paperVignette" cx="50%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#1e2430" />
                <stop offset="100%" stopColor="#11151d" />
              </radialGradient>
            </defs>
            <rect width="800" height="420" fill="url(#paperVignette)" />

            {/* Subtle paper grid & crease lines */}
            <g stroke="rgba(242,239,230,0.06)" strokeWidth="1">
              {[80, 160, 240, 320, 400, 480, 560, 640, 720].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="420" />
              ))}
              {[70, 140, 210, 280, 350].map((y) => (
                <line key={y} x1="0" y1={y} x2="800" y2={y} />
              ))}
            </g>
            <line x1="400" y1="0" x2="400" y2="420" stroke="rgba(242,239,230,0.08)" strokeDasharray="4 6" />
            <line x1="0" y1="210" x2="800" y2="210" stroke="rgba(242,239,230,0.08)" strokeDasharray="4 6" />

            {/* Compass rose */}
            <g transform="translate(742, 62)" opacity="0.68">
              <circle r="22" fill="none" stroke="#F2B33D" strokeWidth="1.2" />
              <path d="M 0 -17 L 5 0 L 0 17 L -5 0 Z" fill="#F2B33D" />
              <text x="0" y="-26" textAnchor="middle" fill="#F2B33D" fontSize="11" fontFamily="Special Elite, monospace">
                N
              </text>
            </g>

            {/* Dashed walking routes + midpoint minute badges */}
            {STORY_CASE.routes.map((route) => {
              const from = locationMap.get(route.from);
              const to = locationMap.get(route.to);
              if (!from || !to) return null;

              const midX = (from.x + to.x) / 2;
              const midY = (from.y + to.y) / 2;
              // Slight perpendicular offset on crossing diagonals so badges never touch.
              const badgeOffsetY = route.id === 'pandal-wada' ? -14 : 0;

              return (
                <g key={route.id}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="#F2B33D"
                    strokeOpacity="0.62"
                    strokeWidth="2.5"
                    strokeDasharray="8 7"
                  />
                  <g transform={`translate(${midX}, ${midY + badgeOffsetY})`}>
                    <rect
                      x="-32"
                      y="-12"
                      width="64"
                      height="24"
                      rx="4"
                      fill="#121620"
                      stroke="#F2B33D"
                      strokeOpacity="0.7"
                      strokeWidth="1.2"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fill="#F2EFE6"
                      fontSize="12"
                      fontFamily="Special Elite, monospace"
                    >
                      {route.minutes} min
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Four location dots */}
            {STORY_CASE.locations.map((loc) => {
              const isCrimeScene = loc.id === 'pandal';
              const color = isCrimeScene ? '#E5484D' : '#F2B33D';
              const labelY = loc.y < 210 ? -24 : 36;
              const subY = loc.y < 210 ? -42 : 53;

              return (
                <g key={loc.id} transform={`translate(${loc.x}, ${loc.y})`}>
                  <circle r="19" fill="none" stroke={color} strokeOpacity="0.55" strokeWidth="1.6" />
                  <circle r="8.5" fill={color} />
                  <text
                    x="0"
                    y={labelY}
                    textAnchor="middle"
                    fill="#F2EFE6"
                    fontSize="16"
                    fontWeight="bold"
                    fontFamily="Oswald, sans-serif"
                    letterSpacing="1"
                  >
                    {loc.name.toUpperCase()}
                  </text>
                  <text
                    x="0"
                    y={subY}
                    textAnchor="middle"
                    fill="#C9CED8"
                    fontSize="11"
                    fontFamily="Special Elite, monospace"
                  >
                    {loc.subtitle}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <p className="town-map-footer">
          Walking times shown in minutes — press <strong>M</strong>, <strong>E</strong>, or{' '}
          <strong>ESC</strong> to close.
        </p>
      </div>
    </div>
  );
}
