/**
 * Full-Screen Noir Paper Museum Floor Plan Modal (`client/src/station/TownMapOverlay.tsx`)
 *
 * Feature:
 *   Full-screen aged dark noir paper floor plan of the Musée Lumière in Paris,
 *   rendering all 5 architectural rooms from `/story/case.ts`, dashed corridors/routes,
 *   and walking time badges in minutes. Opens via `[E] Study the map` at the wall
 *   OR `M` anywhere outside the interrogation.
 *
 * Use cases:
 *   - Let the player cross-check every gala walking time (Kitchen–Grand Gallery 3 min
 *     via the Service Corridor, Wine Cellar–Grand Gallery 6 min, etc.).
 *   - Close cleanly with `M`, `E`, `Esc`, or the Close button.
 */

import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

interface TownMapOverlayProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Renders the full-screen noir paper Musée Lumière Floor Plan modal populated from `STORY_CASE`.
 *
 * @param props - Open state flag and close handler.
 * @returns Full-screen museum floor plan modal JSX or null when closed.
 */
export function TownMapOverlay({ open, onClose }: TownMapOverlayProps) {
  if (!open) {
    return null;
  }

  logCall('TownMapOverlay.render', { open });

  const locationMap = new Map(STORY_CASE.locations.map((loc) => [loc.id, loc]));

  return (
    <div
      className="town-map-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Musée Lumière Floor Plan"
    >
      <div className="town-map-modal paper-map">
        <div className="town-map-header">
          <div>
            <div className="town-map-eyebrow">
              {STORY_CASE.crime.location.toUpperCase()} · CASE {STORY_CASE.crime.id}
            </div>
            <h2 className="town-map-title">MUSEUM FLOOR PLAN</h2>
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
            aria-label="Musée Lumière floor plan showing 5 rooms and walking times in minutes"
          >
            <defs>
              <radialGradient id="paperVignette" cx="50%" cy="50%" r="68%">
                <stop offset="0%" stopColor="#202633" />
                <stop offset="100%" stopColor="#10141c" />
              </radialGradient>
            </defs>
            <rect width="800" height="420" fill="url(#paperVignette)" />

            {/* Subtle architectural drafting grid */}
            <g stroke="rgba(242,239,230,0.055)" strokeWidth="1">
              {[80, 160, 240, 320, 400, 480, 560, 640, 720].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="420" />
              ))}
              {[70, 140, 210, 280, 350].map((y) => (
                <line key={y} x1="0" y1={y} x2="800" y2={y} />
              ))}
            </g>

            {/* Outer Musée Lumière wing perimeter blueprint frame */}
            <rect
              x="44"
              y="38"
              width="712"
              height="344"
              rx="3"
              fill="rgba(242, 239, 230, 0.025)"
              stroke="rgba(242, 179, 61, 0.28)"
              strokeWidth="2"
            />
            <text
              x="60"
              y="58"
              fill="rgba(242, 239, 230, 0.45)"
              fontSize="10"
              fontFamily="Special Elite, monospace"
              letterSpacing="1.6"
            >
              MUSÉE LUMIÈRE · EAST &amp; GALA WING · SCALE 1:250
            </text>

            {/* Compass rose */}
            <g transform="translate(724, 62)" opacity="0.7">
              <circle r="18" fill="none" stroke="#F2B33D" strokeWidth="1.1" />
              <path d="M 0 -13 L 4 0 L 0 13 L -4 0 Z" fill="#F2B33D" />
              <text
                x="0"
                y="-22"
                textAnchor="middle"
                fill="#F2B33D"
                fontSize="10"
                fontFamily="Special Elite, monospace"
              >
                N
              </text>
            </g>

            {/* Architectural room footprints */}
            {STORY_CASE.locations.map((loc) => {
              const isCrimeScene = loc.id === 'grand-gallery';
              const stroke = isCrimeScene ? '#E5484D' : 'rgba(242, 179, 61, 0.62)';
              const fill = isCrimeScene
                ? 'rgba(229, 72, 77, 0.12)'
                : 'rgba(26, 32, 44, 0.84)';
              return (
                <g key={`room-${loc.id}`}>
                  <rect
                    x={loc.x - loc.roomW / 2}
                    y={loc.y - loc.roomH / 2}
                    width={loc.roomW}
                    height={loc.roomH}
                    rx="3"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isCrimeScene ? 2.2 : 1.5}
                  />
                  {/* Inner architectural wall double-line */}
                  <rect
                    x={loc.x - loc.roomW / 2 + 5}
                    y={loc.y - loc.roomH / 2 + 5}
                    width={loc.roomW - 10}
                    height={loc.roomH - 10}
                    rx="1"
                    fill="none"
                    stroke={stroke}
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                </g>
              );
            })}

            {/* Dashed walking routes + midpoint minute badges */}
            {STORY_CASE.routes.map((route) => {
              const from = locationMap.get(route.from);
              const to = locationMap.get(route.to);
              if (!from || !to) return null;

              const midX = (from.x + to.x) / 2;
              const midY = (from.y + to.y) / 2;
              const offsetX =
                route.id === 'cellar-gallery'
                  ? -12
                  : route.id === 'terrace-gallery'
                    ? 10
                    : 0;
              const offsetY =
                route.id === 'kitchen-gallery'
                  ? -18
                  : route.id === 'dock-gallery'
                    ? -18
                    : route.id === 'cellar-gallery'
                      ? 12
                      : 0;
              const hasNote = 'note' in route && Boolean(route.note);
              const pillW = hasNote ? 124 : 58;

              return (
                <g key={route.id}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="#F2B33D"
                    strokeOpacity="0.68"
                    strokeWidth="2.4"
                    strokeDasharray="7 6"
                  />
                  <g transform={`translate(${midX + offsetX}, ${midY + offsetY})`}>
                    <rect
                      x={-pillW / 2}
                      y="-12"
                      width={pillW}
                      height="24"
                      rx="4"
                      fill="#121620"
                      stroke="#F2B33D"
                      strokeOpacity="0.78"
                      strokeWidth="1.2"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fill="#F2EFE6"
                      fontSize="11"
                      fontFamily="Special Elite, monospace"
                    >
                      {hasNote ? `${route.minutes} min · Corridor` : `${route.minutes} min`}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Room labels & center markers */}
            {STORY_CASE.locations.map((loc) => {
              const isCrimeScene = loc.id === 'grand-gallery';
              const color = isCrimeScene ? '#E5484D' : '#F2B33D';

              return (
                <g key={loc.id} transform={`translate(${loc.x}, ${loc.y})`}>
                  <circle r="6" fill={color} />
                  <text
                    x="0"
                    y="-14"
                    textAnchor="middle"
                    fill="#F2EFE6"
                    fontSize="15"
                    fontWeight="bold"
                    fontFamily="Oswald, sans-serif"
                    letterSpacing="1"
                  >
                    {loc.name.toUpperCase()}
                  </text>
                  <text
                    x="0"
                    y="24"
                    textAnchor="middle"
                    fill="#C9CED8"
                    fontSize="10.5"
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
          Musée Lumière walking times (minutes on foot) · Kitchen–Grand Gallery via Service Corridor
          — press <strong>M</strong>, <strong>E</strong>, or <strong>ESC</strong> to close.
        </p>
      </div>
    </div>
  );
}
