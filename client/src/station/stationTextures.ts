/**
 * Procedural Noir Station Textures (`client/src/station/stationTextures.ts`)
 *
 * Feature:
 *   Generates lightweight `THREE.CanvasTexture` assets in memory for the
 *   waiting-area `"TOWN MAP"` wall board and room door signage without requiring
 *   external image files.
 *
 * Use cases:
 *   - Render the placeholder `"TOWN MAP"` blueprint on the Waiting Area wall.
 *   - Render `"INVESTIGATORS ONLY"` and `"INTERROGATION ROOM 02"` door signs.
 */

import * as THREE from 'three';
import { logCall } from '../utils/logger.js';

/**
 * Generates a high-contrast dark noir placeholder `"TOWN MAP"` wall texture.
 *
 * @returns `THREE.CanvasTexture` ready to apply to a wall plane mesh.
 */
export function createTownMapTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createTownMapTexture', {});
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Dark blueprint base
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Stylized road arteries
    ctx.strokeStyle = 'rgba(201, 206, 216, 0.25)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(80, 480);
    ctx.quadraticCurveTo(460, 420, 940, 220);
    ctx.moveTo(220, 140);
    ctx.lineTo(540, 560);
    ctx.moveTo(700, 140);
    ctx.lineTo(600, 560);
    ctx.stroke();

    // Amber border frame
    ctx.strokeStyle = '#F2B33D';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    // Main title
    ctx.fillStyle = '#F2EFE6';
    ctx.font = 'bold 84px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOWN MAP', canvas.width / 2, 130);

    ctx.fillStyle = '#F2B33D';
    ctx.font = '26px "Special Elite", monospace';
    ctx.fillText('PUNE CENTRAL PRECINCT · CASE KP-409', canvas.width / 2, 198);

    // Pins
    const pins = [
      { x: 310, y: 390, label: 'KASBA PETH PANDAL', color: '#E5484D' },
      { x: 560, y: 300, label: 'SHANIWAR WADA', color: '#F2B33D' },
      { x: 760, y: 420, label: 'POLICE STATION', color: '#F2EFE6' },
    ];
    for (const pin of pins) {
      ctx.fillStyle = pin.color;
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pin.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, 24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#F2EFE6';
      ctx.font = 'bold 20px "Special Elite", monospace';
      ctx.fillText(pin.label, pin.x, pin.y + 42);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a crisp noir placard texture for room doors.
 *
 * @param title - Primary sign headline (e.g., `"INVESTIGATORS ONLY"`).
 * @param subtitle - Optional smaller sub-label.
 * @param accentColor - Hex border/accent color (`#E5484D` or `#F2B33D`).
 * @returns `THREE.CanvasTexture` for mounting above a door.
 */
export function createSignTexture(
  title: string,
  subtitle?: string,
  accentColor = '#F2B33D'
): THREE.CanvasTexture {
  logCall('stationTextures.createSignTexture', { title, subtitle, accentColor });
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#101319';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = '#F2EFE6';
    ctx.font = 'bold 40px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, canvas.width / 2, subtitle ? 64 : 80);

    if (subtitle) {
      ctx.fillStyle = accentColor;
      ctx.font = '22px "Special Elite", monospace';
      ctx.fillText(subtitle, canvas.width / 2, 114);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
