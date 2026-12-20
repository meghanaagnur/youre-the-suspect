/**
 * Minimal Speaking-Only Inspector Tag (`client/src/components/InspectorSilhouette.tsx`)
 *
 * Feature:
 *   Replaces the old static 2D silhouette, "Studying your story…" box, and sealed
 *   evidence tray with a minimal floating nameplate + live audio-level bars positioned
 *   near Inspector Moreau's 3D head ONLY while he is actively speaking.
 *
 * Use cases:
 *   - Keep the 3D interrogation table and Moreau's face completely unobstructed.
 *   - Visually signal when Moreau is speaking without static status clutter.
 */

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
 * Renders a tiny floating name + live audio indicator near Moreau's head strictly while speaking.
 *
 * @param props - Speaking flag and normalized live audio RMS level.
 * @returns Floating speaking indicator JSX or `null`.
 */
export function InspectorSilhouette({
  isSpeaking,
  audioLevel,
}: InspectorSilhouetteProps) {
  logCall('InspectorSilhouette.render', { isSpeaking, audioLevel });

  if (!isSpeaking) {
    return null;
  }

  const level = Math.min(1, Math.max(0.18, audioLevel * 1.4));
  const barHeights = [
    Math.round(6 + level * 11),
    Math.round(10 + level * 14),
    Math.round(7 + level * 12),
    Math.round(5 + level * 9),
  ];

  return (
    <div className="inspector-speaking-pill" role="status" aria-live="polite">
      <span className="inspector-speaking-name">Inspector Moreau</span>
      <span className="inspector-audio-bars" aria-hidden="true">
        {barHeights.map((h, idx) => (
          <span key={idx} className="inspector-audio-bar" style={{ height: `${h}px` }} />
        ))}
      </span>
    </div>
  );
}
