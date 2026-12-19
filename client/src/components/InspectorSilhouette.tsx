/**
 * Inspector Silhouette Component (`client/src/components/InspectorSilhouette.tsx`)
 *
 * Feature:
 *   Renders the dark-room centerpiece: an overhead amber lamp fixture illuminating
 *   the silhouette of Inspector Deshmukh with a live voice aura and revealed evidence chips.
 *
 * Use cases:
 *   - Visually anchor the Interrogation screen under the amber cone of light.
 *   - React subtly to Inspector Deshmukh's real-time audio output RMS level.
 *   - Provide a clean swap-in slot for a future Three.js 3D police station scene.
 */

import { CONFIG } from '../../../shared/config.js';
import type { EvidenceId } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface InspectorSilhouetteProps {
  isSpeaking: boolean;
  isThinking: boolean;
  audioLevel: number;
  revealedEvidence: EvidenceId[];
  statusLabel: string;
}

/**
 * Displays Inspector Deshmukh's noir silhouette, amber lamp, voice aura, and evidence chips.
 *
 * @param props - Speaking/thinking flags, audio amplitude, revealed evidence IDs, and status text.
 * @returns Centerpiece interrogation stage JSX.
 */
export function InspectorSilhouette({
  isSpeaking,
  isThinking,
  audioLevel,
  revealedEvidence,
  statusLabel,
}: InspectorSilhouetteProps) {
  logCall('InspectorSilhouette.render', {
    isSpeaking,
    isThinking,
    revealedCount: revealedEvidence.length,
  });

  const auraScale = isSpeaking ? 1 + audioLevel * 0.16 : 1;

  return (
    <div className="center-stage">
      <div className="lamp-fixture" aria-hidden="true">
        <div className="lamp-cord" />
        <div className="lamp-shade" />
      </div>

      <div className="inspector-frame">
        <div
          className={`silhouette-aura ${isSpeaking ? 'speaking' : ''}`}
          style={{ transform: `scale(${auraScale})` }}
        >
          <svg
            className="inspector-svg"
            viewBox="0 0 220 220"
            role="img"
            aria-label="Inspector Deshmukh silhouette under interrogation lamp"
          >
            <defs>
              <linearGradient id="deshmukhRim" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F2B33D" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#F2B33D" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#12141A" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="eyeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F2B33D" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#F2B33D" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Subtle rim light halo behind shoulders */}
            <ellipse cx="110" cy="186" rx="84" ry="52" fill="url(#deshmukhRim)" opacity="0.28" />

            {/* Shoulders & uniform collar */}
            <path
              d="M32 214 C36 168 62 146 88 139 L110 156 L132 139 C158 146 184 168 188 214 Z"
              fill="#0A0C10"
              stroke="url(#deshmukhRim)"
              strokeWidth="2.2"
            />

            {/* Neck */}
            <rect x="94" y="114" width="32" height="34" rx="8" fill="#0B0D12" />

            {/* Police cap & head silhouette */}
            <path
              d="M72 86 C72 52 148 52 148 86 C148 118 131 134 110 134 C89 134 72 118 72 86 Z"
              fill="#0A0C10"
              stroke="url(#deshmukhRim)"
              strokeWidth="1.8"
            />

            {/* Officer peaked cap */}
            <path
              d="M58 70 Q110 30 162 70 L152 80 Q110 66 68 80 Z"
              fill="#090B0F"
              stroke="#F2B33D"
              strokeOpacity="0.55"
              strokeWidth="1.8"
            />
            {/* Cap brim */}
            <path d="M64 78 Q110 92 156 78 L160 83 Q110 99 60 83 Z" fill="#06070A" />
            {/* Cap badge glint */}
            <circle cx="110" cy="59" r="5" fill="#F2B33D" opacity="0.85" />

            {/* Glasses glint under the lamp */}
            <rect x="85" y="92" width="20" height="10" rx="3" fill="url(#eyeGlow)" opacity="0.6" />
            <rect x="115" y="92" width="20" height="10" rx="3" fill="url(#eyeGlow)" opacity="0.6" />
            <line x1="105" y1="97" x2="115" y2="97" stroke="#F2B33D" strokeOpacity="0.55" strokeWidth="1.6" />

            {/* Signature mustache silhouette */}
            <path
              d="M94 115 Q110 109 126 115 Q118 121 110 117 Q102 121 94 115 Z"
              fill="#1E222B"
            />

            {/* Shoulder star epaulets */}
            <circle cx="58" cy="156" r="3" fill="#F2B33D" opacity="0.7" />
            <circle cx="162" cy="156" r="3" fill="#F2B33D" opacity="0.7" />
          </svg>
        </div>

        <div className="inspector-nameplate">
          <h2 className="inspector-title">Inspector Deshmukh</h2>
          <p className="inspector-status-line">{statusLabel}</p>
        </div>

        <div className="evidence-tray" aria-label="Case evidence status">
          {CONFIG.CASE_FILE.evidence.map((item) => {
            const isRevealed = revealedEvidence.includes(item.id);
            return (
              <div
                key={item.id}
                className={`evidence-chip ${isRevealed ? 'revealed' : ''}`}
                title={isRevealed ? item.text : 'Not yet revealed'}
              >
                {item.id}: {isRevealed ? item.label : 'SEALED'}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
