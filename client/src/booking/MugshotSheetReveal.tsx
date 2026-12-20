/**
 * 3-Panel Landscape Mugshot Sheet Reveal (`client/src/booking/MugshotSheetReveal.tsx`)
 *
 * Feature:
 *   Plays immediately after the third booking flash: the three captured 3D photos
 *   (`leftProfile | front | rightProfile`) slide smoothly together into one unified
 *   landscape booking sheet with continuous height-chart lines behind all three and
 *   `"PROFIL G."` / `"FACE"` / `"PROFIL D."` captions. Holds for ~3 seconds with a
 *   subtle camera push-in, then continues automatically. `Space` or click skips.
 *
 * Use cases:
 *   - Bridge the 3D booking room scene seamlessly into the Step 1 `BOOKED` screen.
 */

import { useEffect } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import type { BookingSubject, CapturedMugshotPhotos } from './bookingTypes.js';

interface MugshotSheetRevealProps {
  subject: BookingSubject;
  photos: CapturedMugshotPhotos;
  onContinue: () => void;
}

/**
 * Renders the 3-second animated triptych mugshot sheet reveal with subtle push-in.
 *
 * @param props - Booking subject, 3 captured photo URLs, and completion callback.
 * @returns Full-viewport mugshot sheet reveal JSX.
 */
export function MugshotSheetReveal({
  subject,
  photos,
  onContinue,
}: MugshotSheetRevealProps) {
  logCall('MugshotSheetReveal.render', { name: subject.name });

  useEffect(() => {
    const timer = window.setTimeout(onContinue, CONFIG.BOOKING.SHEET_HOLD_MS);
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onContinue]);

  return (
    <div
      className="mugshot-sheet-reveal-shell"
      role="dialog"
      aria-label="Composite landscape mugshot sheet"
      onClick={onContinue}
    >
      <div className="mugshot-sheet-stage">
        <div className="mugshot-sheet-header">
          <span>{CONFIG.ENDINGS.PLACARD_DEPARTMENT}</span>
          <span>
            {subject.name.toUpperCase()} · {subject.caseCode}
          </span>
          <span>{subject.dateStr}</span>
        </div>

        <div className="mugshot-sheet-triptych">
          <div className="mugshot-sheet-panel from-left">
            <img src={photos.leftProfile} alt={`${subject.name} left profile mugshot`} />
            <div className="mugshot-sheet-caption">PROFIL G.</div>
          </div>

          <div className="mugshot-sheet-panel from-center">
            <img src={photos.front} alt={`${subject.name} front mugshot`} />
            <div className="mugshot-sheet-caption">FACE</div>
          </div>

          <div className="mugshot-sheet-panel from-right">
            <img src={photos.rightProfile} alt={`${subject.name} right profile mugshot`} />
            <div className="mugshot-sheet-caption">PROFIL D.</div>
          </div>
        </div>
      </div>

      <div className="booking-skip-hint">Click or press SPACE to continue</div>
    </div>
  );
}
