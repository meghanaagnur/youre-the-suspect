/**
 * Witness Portrait Card (`client/src/components/WitnessCard.tsx`)
 *
 * Feature:
 *   Displays a warm cream witness statement card beneath photographic evidence items
 *   (`E2`, `E4`) pairing a cached blocky 3D head portrait rendered in code with the
 *   `WITNESS STATEMENT` eyebrow, bold name, role, and concise quote.
 *
 * Use cases:
 *   - Ground `E2` (Hugo Martel, head chef) and `E4` (Amélie Roux, event photographer)
 *     in memorable characters matching the game's low-poly 3D aesthetic.
 */

import { useMemo } from 'react';
import { renderWitnessHead, type WitnessId } from '../characters/renderWitnessHead.js';

interface WitnessCardProps {
  witnessId: WitnessId;
  name: string;
  role: string;
  quote: string;
}

/**
 * Renders a cream witness statement card with a cached blocky 3D head portrait and quote.
 *
 * @param props - Witness ID, display name, role subtitle, and short quote.
 * @returns Compact witness statement card JSX.
 */
export function WitnessCard({ witnessId, name, role, quote }: WitnessCardProps) {
  const portraitUrl = useMemo(() => renderWitnessHead(witnessId), [witnessId]);
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2);

  return (
    <div className="witness-card">
      <div className="witness-avatar" aria-hidden="true">
        {portraitUrl ? (
          <img src={portraitUrl} alt="" />
        ) : (
          <span className="witness-avatar-fallback">{initials}</span>
        )}
      </div>
      <div className="witness-info">
        <div className="witness-eyebrow">WITNESS STATEMENT</div>
        <div className="witness-name-row">
          <strong className="witness-name">{name}</strong>
          <span className="witness-dot">·</span>
          <span className="witness-role">{role}</span>
        </div>
        <p className="witness-quote">&ldquo;{quote}&rdquo;</p>
      </div>
    </div>
  );
}
