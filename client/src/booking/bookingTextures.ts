/**
 * Booking Room Procedural Textures (`client/src/booking/bookingTextures.ts`)
 *
 * Feature:
 *   Generates crisp HTML5 Canvas textures for the 3D booking room:
 *   - Light grey-white height chart wall (`80–200 cm`, black lines every `10 cm`,
 *     labelled on both left and right sides matching the reference photo).
 *   - Dark navy booking placard (`PRÉFECTURE DE POLICE · PARIS / [NAME] / CASE 1503 / [date]`).
 *
 * Use cases:
 *   - Share exact pixel-aligned ruler markings between the live 3D booking scene
 *     and the reusable offscreen capture pipeline.
 */

import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

/** Vertical UV helper returning the wall Y fraction for a given centimetre mark. */
export function getChartLineY(markCm: number, heightPx: number): number {
  const { CHART_MIN_CM, CHART_MAX_CM } = CONFIG.BOOKING;
  const t = (markCm - CHART_MIN_CM) / (CHART_MAX_CM - CHART_MIN_CM);
  // Leave balanced top/bottom wall margins matching the booking wall reference.
  const topPx = heightPx * 0.08;
  const botPx = heightPx * 0.96;
  return botPx - t * (botPx - topPx);
}

/**
 * Generates the light grey-white police booking wall height chart (`80–200 cm`).
 *
 * @returns Configured `THREE.CanvasTexture` in `SRGBColorSpace`.
 */
export function createHeightChartWallTexture(): THREE.CanvasTexture {
  logCall('bookingTextures.createHeightChartWallTexture', {});
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Soft light grey-white plaster wall with gentle vignette at edges.
    ctx.fillStyle = '#dddad2';
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w / 2, h * 0.38, 120, w / 2, h * 0.5, 760);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    grad.addColorStop(1, 'rgba(60, 62, 68, 0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const { CHART_MIN_CM, CHART_MAX_CM, CHART_STEP_CM } = CONFIG.BOOKING;
    ctx.textBaseline = 'bottom';

    for (let cm = CHART_MIN_CM; cm <= CHART_MAX_CM; cm += CHART_STEP_CM) {
      const y = getChartLineY(cm, h);
      const isMajor = cm % 20 === 0;

      // Subtle minor 5 cm tick between lines.
      if (cm < CHART_MAX_CM) {
        const yMid = getChartLineY(cm + CHART_STEP_CM / 2, h);
        ctx.strokeStyle = 'rgba(24, 26, 30, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, yMid);
        ctx.lineTo(w, yMid);
        ctx.stroke();
      }

      // Crisp black 10 cm height line.
      ctx.strokeStyle = isMajor ? 'rgba(18, 20, 24, 0.72)' : 'rgba(24, 26, 30, 0.45)';
      ctx.lineWidth = isMajor ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      // Number labels on BOTH sides of the wall.
      ctx.fillStyle = '#1b1d22';
      ctx.font = `700 ${isMajor ? 28 : 24}px "Oswald", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(String(cm), 26, y - 5);
      ctx.textAlign = 'right';
      ctx.fillText(String(cm), w - 26, y - 5);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates the dark navy Préfecture de Police booking placard held by the suspect.
 *
 * @param name - Suspect display name.
 * @param caseCode - Case code (e.g. `"CASE 1503"`).
 * @param dateStr - Formatted booking date (`DD.MM.YYYY`).
 * @returns Configured `THREE.CanvasTexture` in `SRGBColorSpace`.
 */
export function createBookingPlacardTexture(
  name: string,
  caseCode: string,
  dateStr: string
): THREE.CanvasTexture {
  logCall('bookingTextures.createBookingPlacardTexture', { name, caseCode, dateStr });
  const w = 512;
  const h = 230;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#4c5566';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#d0d5df';
    ctx.font = '400 22px "Special Elite", monospace';
    ctx.fillText(CONFIG.ENDINGS.PLACARD_DEPARTMENT, w / 2, 58);

    const upperName = name.toUpperCase();
    const fontSize = upperName.length > 12 ? 48 : upperName.length > 8 ? 58 : 68;
    ctx.fillStyle = '#f2efe6';
    ctx.font = `700 ${fontSize}px "Oswald", sans-serif`;
    ctx.fillText(upperName, w / 2, 138);

    ctx.fillStyle = '#cfd4dd';
    ctx.font = '400 24px "Special Elite", monospace';
    ctx.fillText(`${caseCode} · ${dateStr}`, w / 2, 190);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
