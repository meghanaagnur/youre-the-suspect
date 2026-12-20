/**
 * Booking Room Procedural Textures (`client/src/booking/bookingTextures.ts`)
 *
 * Feature:
 *   Generates crisp HTML5 Canvas textures for the 3D booking room:
 *   - Light grey-white height chart wall (`80–200 cm`, black lines every `10 cm`,
 *     with optional inset edge labels for the live 16:9 scene or pure continuous
 *     lines for the 3-panel composite mugshot sheet).
 *   - Dark navy booking placard (`PRÉFECTURE DE POLICE · PARIS / [NAME] / CASE 1503 / [date]`).
 *
 * Use cases:
 *   - Share exact pixel-aligned ruler markings between the live 3D booking scene,
 *     the reusable offscreen capture pipeline, and the `1920×1080` landscape sheet.
 */

import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

export interface HeightChartWallOptions {
  /** Whether to draw `80..200` numeric labels directly on the wall texture. */
  includeEdgeLabels?: boolean;
  /** Horizontal pixel inset from texture edges for the numeric labels. */
  labelInsetPx?: number;
}

/**
 * Computes the vertical canvas pixel Y for a given centimetre mark (`80..200`).
 * Maps `200 cm` to `0.04 * h` and `80 cm` to `0.96 * h`, so on a `1.74 m` wall
 * centered at `Y = 1.25 m`, `80 cm = 0.45 m` and `200 cm = 2.05 m` exactly.
 *
 * @param markCm - Height value in centimetres.
 * @param heightPx - Canvas height in pixels.
 * @returns Vertical pixel coordinate from top of canvas.
 */
export function getChartLineY(markCm: number, heightPx: number): number {
  const { CHART_MIN_CM, CHART_MAX_CM } = CONFIG.BOOKING;
  const t = (markCm - CHART_MIN_CM) / (CHART_MAX_CM - CHART_MIN_CM);
  const topPx = heightPx * 0.04;
  const botPx = heightPx * 0.96;
  return botPx - t * (botPx - topPx);
}

/**
 * Generates the light grey-white police booking wall height chart (`80–200 cm`).
 *
 * @param options - Controls whether edge labels are drawn and their horizontal inset.
 * @returns Configured `THREE.CanvasTexture` in `SRGBColorSpace`.
 */
export function createHeightChartWallTexture(
  options: HeightChartWallOptions = {}
): THREE.CanvasTexture {
  const includeEdgeLabels = options.includeEdgeLabels ?? true;
  const labelInsetPx = options.labelInsetPx ?? 130;
  logCall('bookingTextures.createHeightChartWallTexture', {
    includeEdgeLabels,
    labelInsetPx,
  });

  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Clean light grey-white booking wall.
    ctx.fillStyle = '#dddad2';
    ctx.fillRect(0, 0, w, h);

    const { CHART_MIN_CM, CHART_MAX_CM, CHART_STEP_CM } = CONFIG.BOOKING;
    ctx.textBaseline = 'bottom';

    for (let cm = CHART_MIN_CM; cm <= CHART_MAX_CM; cm += CHART_STEP_CM) {
      const y = getChartLineY(cm, h);
      const isMajor = cm % 20 === 0;

      // Subtle minor 5 cm tick between 10 cm lines.
      if (cm < CHART_MAX_CM) {
        const yMid = getChartLineY(cm + CHART_STEP_CM / 2, h);
        ctx.strokeStyle = 'rgba(24, 26, 30, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, yMid);
        ctx.lineTo(w, yMid);
        ctx.stroke();
      }

      // Crisp black 10 cm height line spanning edge-to-edge continuously.
      ctx.strokeStyle = isMajor ? 'rgba(18, 20, 24, 0.72)' : 'rgba(24, 26, 30, 0.45)';
      ctx.lineWidth = isMajor ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      if (includeEdgeLabels) {
        ctx.fillStyle = '#1b1d22';
        ctx.font = `700 ${isMajor ? 28 : 24}px "Oswald", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(String(cm), labelInsetPx, y - 5);
        ctx.textAlign = 'right';
        ctx.fillText(String(cm), w - labelInsetPx, y - 5);
      }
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
