/**
 * Landscape Mugshot Sheet Composer & Exporter (`client/src/booking/mugshotSheetComposer.ts`)
 *
 * Feature:
 *   Composes all three captured 3D booking room photos (`leftProfile | front | rightProfile`)
 *   into one unified **1920×1080 landscape** booking sheet PNG with continuous
 *   `80–200 cm` height chart lines running across all three frames, readable placard
 *   in each, archive header, and `"PROFIL G."` / `"FACE"` / `"PROFIL D."` captions.
 *
 * Use cases:
 *   - Supply the landscape booking sheet shown on Step 1 (`BOOKED`).
 *   - Export exact `1920×1080` PNG downloads named `mugshot-[name]-case1503.png`.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import type { BookingSubject, CapturedMugshotPhotos } from './bookingTypes.js';

/** Loads an in-memory image data URL for HTML5 Canvas compositing. */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Triggers a browser PNG download from an HTML5 `<canvas>` element. */
function downloadCanvas(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Builds a clean slug filename matching `mugshot-[name]-case1503.png`. */
export function getMugshotFilename(playerName: string): string {
  const safeSlug = playerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'suspect';
  return `mugshot-${safeSlug}-case1503.png`;
}

/**
 * Renders the 3-up landscape booking sheet onto an offscreen `1920×1080` HTML5 Canvas.
 *
 * @param subject - Subject metadata (`name`, `caseCode`, `dateStr`).
 * @param photos - Captured `{ leftProfile, front, rightProfile }` data URLs.
 * @returns Offscreen `1920×1080` `HTMLCanvasElement`.
 */
export async function renderLandscapeMugshotSheetCanvas(
  subject: BookingSubject,
  photos: CapturedMugshotPhotos
): Promise<HTMLCanvasElement> {
  const width = CONFIG.BOOKING.SHEET_WIDTH;
  const height = CONFIG.BOOKING.SHEET_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  // Light grey-white archival sheet background.
  ctx.fillStyle = '#dcd9d1';
  ctx.fillRect(0, 0, width, height);

  const marginX = 56;
  const headerBottom = 104;
  const captionH = 68;
  const footerPad = 42;
  const gridX = marginX;
  const gridY = headerBottom + 24;
  const gridW = width - marginX * 2;
  const gridH = height - gridY - footerPad;
  const photoH = gridH - captionH;
  const panelW = gridW / 3;

  // Header metadata rule.
  ctx.fillStyle = '#1b1e25';
  ctx.font = '400 28px "Special Elite", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(CONFIG.ENDINGS.PLACARD_DEPARTMENT, marginX, 74);

  ctx.font = '700 34px "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${subject.name.toUpperCase()}  ·  ${subject.caseCode}`, width / 2, 74);

  ctx.font = '400 26px "Special Elite", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(subject.dateStr, width - marginX, 74);

  ctx.strokeStyle = '#1b1e25';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(marginX, headerBottom);
  ctx.lineTo(width - marginX, headerBottom);
  ctx.stroke();

  // Load all 3 booking photos in parallel.
  const [leftImg, frontImg, rightImg] = await Promise.all([
    loadImage(photos.leftProfile),
    loadImage(photos.front),
    loadImage(photos.rightProfile),
  ]);

  const panels: Array<{ img: HTMLImageElement | null; caption: string }> = [
    { img: leftImg, caption: 'PROFIL G.' },
    { img: frontImg, caption: 'FACE' },
    { img: rightImg, caption: 'PROFIL D.' },
  ];

  // Draw all 3 panels flush side-by-side (0px vertical offset so height-chart lines stay continuous!).
  panels.forEach((panel, idx) => {
    const px = gridX + idx * panelW;

    ctx.fillStyle = '#c8c4ba';
    ctx.fillRect(px, gridY, panelW, photoH);

    if (panel.img) {
      const imgRatio = panel.img.width / Math.max(1, panel.img.height);
      const boxRatio = panelW / Math.max(1, photoH);
      let sx = 0;
      let sy = 0;
      let sw = panel.img.width;
      let sh = panel.img.height;
      if (imgRatio > boxRatio) {
        sw = panel.img.height * boxRatio;
        sx = (panel.img.width - sw) / 2;
      } else {
        sh = panel.img.width / boxRatio;
        sy = (panel.img.height - sh) / 2;
      }
      ctx.drawImage(panel.img, sx, sy, sw, sh, px, gridY, panelW, photoH);
    }

    // Subtle hairline divider between poses.
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, gridY);
      ctx.lineTo(px, gridY + gridH);
      ctx.stroke();
    }

    // Dark caption bar beneath each frame.
    ctx.fillStyle = '#141922';
    ctx.fillRect(px, gridY + photoH, panelW, captionH);
    ctx.fillStyle = '#f2efe6';
    ctx.font = '400 28px "Special Elite", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(panel.caption, px + panelW / 2, gridY + photoH + 44);
  });

  // Outer frame border wrapping all three panels as one archival sheet.
  ctx.strokeStyle = '#1b1e25';
  ctx.lineWidth = 5;
  ctx.strokeRect(gridX, gridY, gridW, gridH);

  // Exact linear projection matching captureBookingPhotos camera (y=1.24, visibleH=1.904 at z=-0.58).
  // Height chart maps 80 cm -> Y=0.45 m and 200 cm -> Y=2.05 m.
  const { CHART_MIN_CM, CHART_MAX_CM, CHART_STEP_CM } = CONFIG.BOOKING;
  ctx.textBaseline = 'bottom';
  for (let cm = CHART_MIN_CM; cm <= CHART_MAX_CM; cm += CHART_STEP_CM) {
    const worldY = 0.45 + ((cm - CHART_MIN_CM) / (CHART_MAX_CM - CHART_MIN_CM)) * 1.6;
    const yPx = gridY + photoH * (0.5 - (worldY - 1.24) / 1.904);
    if (yPx < gridY + 18 || yPx > gridY + photoH - 6) {
      continue;
    }
    const isMajor = cm % 20 === 0;
    ctx.fillStyle = '#14171d';
    ctx.font = `700 ${isMajor ? 28 : 24}px "Oswald", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(String(cm), gridX + 18, yPx - 4);
    ctx.textAlign = 'right';
    ctx.fillText(String(cm), gridX + gridW - 18, yPx - 4);
  }

  // Subtle archival watermark footer strip.
  ctx.fillStyle = '#4a4e57';
  ctx.font = '400 18px "Special Elite", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ARCHIVES JUDICIAIRES · MUSÉE LUMIÈRE · DOSSIER ML-1503', width / 2, height - 12);

  return canvas;
}

/**
 * Generates an in-memory PNG data URL of the exact `1920×1080` landscape mugshot sheet.
 *
 * @param subject - Subject metadata.
 * @param photos - Captured 3-pose photos.
 * @returns PNG data URL string.
 */
export async function composeLandscapeMugshotSheet(
  subject: BookingSubject,
  photos: CapturedMugshotPhotos
): Promise<string> {
  logCall('mugshotSheetComposer.composeLandscapeMugshotSheet', {
    name: subject.name,
    caseCode: subject.caseCode,
  });
  const canvas = await renderLandscapeMugshotSheetCanvas(subject, photos);
  return canvas.toDataURL('image/png');
}

/**
 * Renders and triggers download of the exact `1920×1080` landscape mugshot sheet PNG
 * named `mugshot-[name]-case1503.png`.
 *
 * @param subject - Subject metadata.
 * @param photos - Captured 3-pose photos.
 */
export async function downloadLandscapeMugshotSheet(
  subject: BookingSubject,
  photos: CapturedMugshotPhotos
): Promise<void> {
  const filename = getMugshotFilename(subject.name);
  logCall('mugshotSheetComposer.downloadLandscapeMugshotSheet', {
    name: subject.name,
    filename,
    width: CONFIG.BOOKING.SHEET_WIDTH,
    height: CONFIG.BOOKING.SHEET_HEIGHT,
  });
  const canvas = await renderLandscapeMugshotSheetCanvas(subject, photos);
  downloadCanvas(canvas, filename);
}
