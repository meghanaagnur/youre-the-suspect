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

  // Seamless edge-to-edge height-chart paper background (no header, no captions, no borders).
  ctx.fillStyle = '#dddad2';
  ctx.fillRect(0, 0, width, height);

  // Load all 3 chest-up booking photos (each exact 640×1080) in parallel.
  const [leftImg, frontImg, rightImg] = await Promise.all([
    loadImage(photos.leftProfile),
    loadImage(photos.front),
    loadImage(photos.rightProfile),
  ]);

  const panelW = width / 3; // 640 px exact
  const panels = [leftImg, frontImg, rightImg];

  panels.forEach((img, idx) => {
    const px = idx * panelW;
    if (img) {
      const imgRatio = img.width / Math.max(1, img.height);
      const boxRatio = panelW / Math.max(1, height);
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (imgRatio > boxRatio) {
        sw = img.height * boxRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / boxRatio;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, px, 0, panelW, height);
    }

    // Ultra-subtle join hairline so the three poses read as ONE continuous height-chart sheet.
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
    }
  });

  // Outer left/right height-chart cm numbers aligned to the exact camera projection
  // (y=1.18 m, visibleH=1.586 m at z=-0.58 m; 80 cm -> 0.45 m, 200 cm -> 2.05 m).
  const { CHART_MIN_CM, CHART_MAX_CM, CHART_STEP_CM } = CONFIG.BOOKING;
  ctx.textBaseline = 'bottom';
  for (let cm = CHART_MIN_CM; cm <= CHART_MAX_CM; cm += CHART_STEP_CM) {
    const worldY = 0.45 + ((cm - CHART_MIN_CM) / (CHART_MAX_CM - CHART_MIN_CM)) * 1.6;
    const yPx = height * (0.5 - (worldY - 1.18) / 1.586);
    if (yPx < 24 || yPx > height - 12) {
      continue;
    }
    const isMajor = cm % 20 === 0;
    ctx.fillStyle = '#181b22';
    ctx.font = `700 ${isMajor ? 30 : 26}px "Oswald", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(String(cm), 18, yPx - 4);
    ctx.textAlign = 'right';
    ctx.fillText(String(cm), width - 18, yPx - 4);
  }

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
