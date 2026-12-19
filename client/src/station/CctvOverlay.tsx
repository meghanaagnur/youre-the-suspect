/**
 * Fixed Corner CCTV Overlay (`client/src/station/CctvOverlay.tsx`)
 *
 * Feature:
 *   Displays a subtle security-camera frame overlay (`CAM 02`, blinking `REC` dot,
 *   live running timestamp, faint scanlines, and vignette) when seated in the
 *   interrogation room.
 *
 * Use cases:
 *   - Frame the fixed corner CCTV angle during `INTERROGATION` mode without blocking
 *     clicks or keys on the black-box interrogation UI.
 */

import { useEffect, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

/**
 * Formats a `Date` as a compact CCTV timestamp (`YYYY-MM-DD HH:MM:SS`).
 *
 * @param date - Current wall-clock time.
 * @returns Monospace CCTV timestamp string.
 */
function formatCctvTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Renders the non-interactive CCTV security camera overlay.
 *
 * @returns CCTV HUD frame overlay JSX.
 */
export function CctvOverlay() {
  const [timestamp, setTimestamp] = useState(() => formatCctvTimestamp(new Date()));
  logCall('CctvOverlay.render', { label: CONFIG.STATION.CCTV_LABEL });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimestamp(formatCctvTimestamp(new Date()));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="cctv-overlay" aria-hidden="true">
      <div className="cctv-scanlines" />
      <div className="cctv-vignette" />
      <div className="cctv-hud-top">
        <span className="cctv-rec-dot" />
        <span className="cctv-label">{CONFIG.STATION.CCTV_LABEL}</span>
        <span className="cctv-timestamp">{timestamp}</span>
      </div>
      <div className="cctv-corner tl" />
      <div className="cctv-corner tr" />
      <div className="cctv-corner bl" />
      <div className="cctv-corner br" />
    </div>
  );
}
