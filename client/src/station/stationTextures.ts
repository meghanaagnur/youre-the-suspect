/**
 * Procedural Noir Station Textures (`client/src/station/stationTextures.ts`)
 *
 * Feature:
 *   Generates lightweight `THREE.CanvasTexture` assets in memory for the
 *   waiting-area `"TOWN MAP"` wall board (populated directly from `/story/case.ts`)
 *   and room door signage without requiring external image files.
 *
 * Use cases:
 *   - Render the 4-location noir blueprint with dashed routes & walking times on the wall.
 *   - Render `"INVESTIGATORS ONLY"`, `"INTERROGATION 01"`, and `"INTERROGATION 02"` signs.
 */

import * as THREE from 'three';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

/**
 * Generates a high-contrast dark noir `"TOWN MAP"` wall texture from `STORY_CASE`.
 *
 * @returns `THREE.CanvasTexture` ready to apply to the Waiting Area wall map plane.
 */
export function createTownMapTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createTownMapTexture', {});
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle blueprint grid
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

    ctx.strokeStyle = '#F2B33D';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    ctx.fillStyle = '#F2EFE6';
    ctx.font = 'bold 68px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOWN MAP', canvas.width / 2, 78);

    ctx.fillStyle = '#F2B33D';
    ctx.font = '22px "Special Elite", monospace';
    ctx.fillText('WALKING TIMES (MINUTES) · CASE KP-409', canvas.width / 2, 126);

    const scaleX = (x: number) => 92 + (x / 800) * 840;
    const scaleY = (y: number) => 165 + (y / 420) * 410;
    const locMap = new Map(STORY_CASE.locations.map((l) => [l.id, l]));

    // Dashed routes
    ctx.save();
    ctx.setLineDash([12, 9]);
    ctx.strokeStyle = 'rgba(242, 179, 61, 0.65)';
    ctx.lineWidth = 4;
    for (const route of STORY_CASE.routes) {
      const from = locMap.get(route.from);
      const to = locMap.get(route.to);
      if (!from || !to) continue;
      ctx.beginPath();
      ctx.moveTo(scaleX(from.x), scaleY(from.y));
      ctx.lineTo(scaleX(to.x), scaleY(to.y));
      ctx.stroke();
    }
    ctx.restore();

    // Route minute pills
    ctx.font = 'bold 20px "Special Elite", monospace';
    for (const route of STORY_CASE.routes) {
      const from = locMap.get(route.from);
      const to = locMap.get(route.to);
      if (!from || !to) continue;
      const mx = (scaleX(from.x) + scaleX(to.x)) / 2;
      const my = (scaleY(from.y) + scaleY(to.y)) / 2 + (route.id === 'pandal-wada' ? -18 : 0);
      ctx.fillStyle = '#121620';
      ctx.fillRect(mx - 38, my - 15, 76, 30);
      ctx.strokeStyle = '#F2B33D';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx - 38, my - 15, 76, 30);
      ctx.fillStyle = '#F2EFE6';
      ctx.fillText(`${route.minutes} min`, mx, my + 2);
    }

    // Location dots
    for (const loc of STORY_CASE.locations) {
      const lx = scaleX(loc.x);
      const ly = scaleY(loc.y);
      const color = loc.id === 'pandal' ? '#E5484D' : '#F2B33D';

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx, ly, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F2EFE6';
      ctx.font = 'bold 22px Oswald, sans-serif';
      ctx.fillText(loc.name.toUpperCase(), lx, ly + (loc.y < 210 ? -28 : 34));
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

/**
 * Generates a subtle procedural frosted-glass noise texture for Door 01's window
 * so the real 3D Inspector and Rohan models behind it read as blurred and translucent.
 *
 * @returns Low-resolution repeating `THREE.CanvasTexture` for frosted glass roughness/tint.
 */
export function createFrostedGlassTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createFrostedGlassTexture', {});
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#c8d4e3';
    ctx.fillRect(0, 0, size, size);

    // Soft grainy frost speckles & vertical privacy smear lines.
    for (let i = 0; i < 900; i += 1) {
      const x = (i * 73) % size;
      const y = (i * 41 + Math.floor(i / 5) * 7) % size;
      const bright = i % 2 === 0;
      ctx.fillStyle = bright ? 'rgba(255, 255, 255, 0.28)' : 'rgba(120, 136, 160, 0.22)';
      ctx.fillRect(x, y, 2, (i % 5) + 2);
    }

    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size * 0.72);
    grad.addColorStop(0, 'rgba(242, 198, 120, 0.16)');
    grad.addColorStop(1, 'rgba(18, 24, 34, 0.36)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
