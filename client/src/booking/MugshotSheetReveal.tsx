/**
 * Seamless 3-Panel Mugshot Sheet Slide Transition (`client/src/booking/MugshotSheetReveal.tsx`)
 *
 * Feature:
 *   Plays immediately after the third booking flash: the three chest-up photos
 *   (`leftProfile | front | rightProfile`) slide quickly together (`~0.65 s`) into ONE
 *   seamless continuous height-chart sheet with zero header, captions, or separate frames,
 *   then transitions straight into the Final Screen.
 *
 * Use cases:
 *   - Seamless visual handoff from the 3D booking room directly into `FinalCaseScreen`.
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
 * Renders the quick seamless 3-up slide-together transition straight into the Final Screen.
 *
 * @param props - Booking subject, 3 captured photo URLs, and completion callback.
 * @returns Seamless triptych transition JSX.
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
      aria-label="Seamless landscape mugshot sheet"
      onClick={onContinue}
    >
      <div className="mugshot-sheet-stage seamless">
        <div className="mugshot-sheet-triptych seamless">
          <div className="mugshot-sheet-panel from-left seamless">
            <img src={photos.leftProfile} alt={`${subject.name} left profile mugshot`} />
          </div>
          <div className="mugshot-sheet-panel from-center seamless">
            <img src={photos.front} alt={`${subject.name} front mugshot`} />
          </div>
          <div className="mugshot-sheet-panel from-right seamless">
            <img src={photos.rightProfile} alt={`${subject.name} right profile mugshot`} />
          </div>
        </div>
      </div>
    </div>
  );
}
