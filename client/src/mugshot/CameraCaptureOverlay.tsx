/**
 * Room 02 Camera Countdown Badge (`client/src/mugshot/CameraCaptureOverlay.tsx`)
 *
 * Feature:
 *   Compact non-blocking corner indicator displayed ONLY while the webcam is
 *   actively running its 3-2-1 countdown inside Interrogation Room 02.
 *
 * Use cases:
 *   - Clearly signal to the player when the camera turns on and snaps its one frame.
 *   - Disappear immediately once all webcam `MediaStream` tracks are stopped.
 */

import { logCall } from '../utils/logger.js';

interface CameraCaptureOverlayProps {
  isCameraOn: boolean;
  countdown: number | null;
}

/**
 * Renders the `"CAMERA ON"` badge with a 3-2-1 countdown while capturing.
 *
 * @param props - Active camera state and countdown integer (`3 | 2 | 1 | null`).
 * @returns Corner indicator JSX or `null` when camera is off.
 */
export function CameraCaptureOverlay({ isCameraOn, countdown }: CameraCaptureOverlayProps) {
  if (!isCameraOn) {
    return null;
  }

  logCall('CameraCaptureOverlay.render', { isCameraOn, countdown });

  return (
    <div className="camera-capture-badge" role="status" aria-live="assertive">
      <span className="camera-rec-dot" aria-hidden="true" />
      <span className="camera-badge-label">CAMERA ON</span>
      {countdown !== null && (
        <span className="camera-countdown-num">{countdown}</span>
      )}
    </div>
  );
}
