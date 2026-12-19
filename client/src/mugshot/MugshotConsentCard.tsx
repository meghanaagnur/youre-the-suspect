/**
 * Title Screen Mugshot Consent Card (`client/src/mugshot/MugshotConsentCard.tsx`)
 *
 * Feature:
 *   Small noir-styled privacy consent card displayed right after the player selects
 *   a 3D character preset on the Title screen.
 *
 * Use cases:
 *   - Ask explicit permission before ever accessing the webcam.
 *   - Offer clear `"Yes, take my mugshot"` and `"No thanks"` buttons.
 */

import type { MugshotConsent } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface MugshotConsentCardProps {
  consent: MugshotConsent;
  onChoose: (choice: 'yes' | 'no') => void;
}

/**
 * Renders the noir mugshot camera consent card.
 *
 * @param props - Current consent state and choice callback.
 * @returns Consent card JSX.
 */
export function MugshotConsentCard({ consent, onChoose }: MugshotConsentCardProps) {
  logCall('MugshotConsentCard.render', { consent });

  return (
    <div className="mugshot-consent-card" role="region" aria-label="Mugshot camera consent">
      <div className="mugshot-consent-eyebrow">OPTIONAL · REAL MUGSHOT</div>
      <p className="mugshot-consent-text">
        Want a real mugshot if you get arrested? We&apos;ll take ONE photo with your webcam.
        It&apos;s only used to make your mugshot and is never saved.
      </p>
      <div className="mugshot-consent-actions">
        <button
          type="button"
          className={`mugshot-consent-btn yes ${consent === 'yes' ? 'active' : ''}`}
          aria-pressed={consent === 'yes'}
          onClick={() => onChoose('yes')}
        >
          Yes, take my mugshot
        </button>
        <button
          type="button"
          className={`mugshot-consent-btn no ${consent === 'no' ? 'active' : ''}`}
          aria-pressed={consent === 'no'}
          onClick={() => onChoose('no')}
        >
          No thanks
        </button>
      </div>
    </div>
  );
}
