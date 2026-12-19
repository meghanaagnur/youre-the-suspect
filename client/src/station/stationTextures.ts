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
 * Generates a realistic painted-metal door sign plate texture (dark steel plate,
 * off-white lettering, subtle corner rivets, and a thin coloured stripe — no neon border).
 *
 * @param title - Primary sign headline (e.g., `"INVESTIGATORS ONLY"`).
 * @param subtitle - Optional smaller sub-label.
 * @param stripeColor - Thin painted accent stripe hex color.
 * @returns `THREE.CanvasTexture` for mounting on a metal sign plate above a door.
 */
export function createSignTexture(
  title: string,
  subtitle?: string,
  stripeColor = '#D9A036'
): THREE.CanvasTexture {
  logCall('stationTextures.createSignTexture', { title, subtitle, stripeColor });
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Brushed dark painted steel plate
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#222833');
    grad.addColorStop(1, '#161b23');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle brushed horizontal grain
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let y = 0; y < canvas.height; y += 4) {
      ctx.fillRect(0, y, canvas.width, 1);
    }

    // Muted dark bevel edge (no neon border)
    ctx.strokeStyle = '#363f50';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    // Four painted metal corner rivets
    ctx.fillStyle = '#475266';
    const rivets: [number, number][] = [
      [18, 18],
      [canvas.width - 18, 18],
      [18, canvas.height - 18],
      [canvas.width - 18, canvas.height - 18],
    ];
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thin painted coloured stripe along bottom of the plate
    ctx.fillStyle = stripeColor;
    ctx.fillRect(16, canvas.height - 20, canvas.width - 32, 7);

    // Crisp off-white painted lettering
    ctx.fillStyle = '#EDE8DC';
    ctx.font = 'bold 40px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, canvas.width / 2, subtitle ? 58 : 76);

    if (subtitle) {
      ctx.fillStyle = '#B8C0CE';
      ctx.font = '21px "Special Elite", monospace';
      ctx.fillText(subtitle, canvas.width / 2, 106);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a denser procedural frosted-glass noise texture for Door 01's window
 * so Inspector Deshmukh and Rohan read strictly as blurred moving silhouettes.
 *
 * @returns Low-resolution `THREE.CanvasTexture` simulating frosted privacy glass.
 */
export function createFrostedGlassTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createFrostedGlassTexture', {});
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Milky frosted glass base
    ctx.fillStyle = '#c4cedb';
    ctx.fillRect(0, 0, size, size);

    // Dense acid-etched frost micro-speckles and soft blur streaks
    for (let i = 0; i < 2400; i += 1) {
      const x = (i * 67 + Math.floor(i / 11) * 13) % size;
      const y = (i * 37 + Math.floor(i / 7) * 5) % size;
      const bright = i % 3 !== 0;
      ctx.fillStyle = bright ? 'rgba(245, 248, 255, 0.34)' : 'rgba(92, 106, 126, 0.28)';
      ctx.fillRect(x, y, 2, (i % 4) + 2);
    }

    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.72);
    grad.addColorStop(0, 'rgba(242, 198, 120, 0.22)');
    grad.addColorStop(1, 'rgba(22, 28, 40, 0.44)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a procedural noir evidence cork-board texture with pinned crime photos,
 * index cards, pushpins, and criss-crossing red yarn for the East hallway wall.
 *
 * @returns `THREE.CanvasTexture` for the hallway investigation cork board.
 */
export function createCorkBoardTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createCorkBoardTexture', {});
  const w = 1024;
  const h = 576;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Warm aged cork base
    ctx.fillStyle = '#755638';
    ctx.fillRect(0, 0, w, h);

    // Cork grain speckles
    for (let i = 0; i < 3600; i += 1) {
      const x = (i * 97 + Math.floor(i / 17) * 31) % w;
      const y = (i * 53 + Math.floor(i / 13) * 19) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 28, 15, 0.22)' : 'rgba(182, 146, 102, 0.16)';
      ctx.fillRect(x, y, 4, 3);
    }

    // Pinned Polaroid photos & case cards
    const cards: { x: number; y: number; cw: number; ch: number; rot: number; label: string; dark?: boolean }[] = [
      { x: 95, y: 78, cw: 170, ch: 185, rot: -0.05, label: 'KASBA PANDAL', dark: true },
      { x: 355, y: 65, cw: 185, ch: 135, rot: 0.04, label: 'SWIGGY 9:20 PM' },
      { x: 625, y: 80, cw: 165, ch: 185, rot: -0.03, label: 'SHANIWAR WADA', dark: true },
      { x: 830, y: 120, cw: 145, ch: 150, rot: 0.07, label: '8:50 WITNESS' },
      { x: 185, y: 315, cw: 195, ch: 145, rot: 0.03, label: 'TIMELINE 9:05' },
      { x: 470, y: 295, cw: 180, ch: 195, rot: -0.04, label: 'SUSPECTS', dark: true },
      { x: 745, y: 330, cw: 185, ch: 145, rot: 0.02, label: 'CHAI STALL 8 MIN' },
    ];

    const pins: [number, number][] = [];

    for (const c of cards) {
      ctx.save();
      ctx.translate(c.x + c.cw / 2, c.y + c.ch / 2);
      ctx.rotate(c.rot);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(-c.cw / 2 + 6, -c.ch / 2 + 8, c.cw, c.ch);

      ctx.fillStyle = '#EAE3D2';
      ctx.fillRect(-c.cw / 2, -c.ch / 2, c.cw, c.ch);

      if (c.dark) {
        // Dark photo frame inside polaroid
        ctx.fillStyle = '#202632';
        ctx.fillRect(-c.cw / 2 + 12, -c.ch / 2 + 16, c.cw - 24, c.ch - 56);
        ctx.fillStyle = 'rgba(242, 179, 61, 0.25)';
        ctx.beginPath();
        ctx.arc(0, -14, 28, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Typewritten note lines
        ctx.fillStyle = '#5c5850';
        for (let ly = -c.ch / 2 + 48; ly < c.ch / 2 - 22; ly += 18) {
          ctx.fillRect(-c.cw / 2 + 16, ly, c.cw - 36, 4);
        }
      }

      ctx.fillStyle = '#23201c';
      ctx.font = 'bold 17px "Special Elite", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(c.label, 0, c.ch / 2 - 16);
      ctx.restore();

      pins.push([c.x + c.cw / 2, c.y + 16]);
    }

    // Criss-crossing red investigation string
    ctx.strokeStyle = '#D93B3F';
    ctx.lineWidth = 4;
    const links: [number, number][] = [
      [0, 1],
      [1, 2],
      [2, 3],
      [0, 4],
      [4, 5],
      [1, 5],
      [5, 6],
      [2, 6],
      [3, 6],
    ];
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(pins[a][0], pins[a][1]);
      ctx.lineTo(pins[b][0], pins[b][1]);
      ctx.stroke();
    }

    // Red pushpins on top of string intersections
    for (const [px, py] of pins) {
      ctx.fillStyle = '#E5484D';
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7B4B6';
      ctx.beginPath();
      ctx.arc(px - 2, py - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle dark vignette around cork board edges
    const vig = ctx.createRadialGradient(w / 2, h / 2, 160, w / 2, h / 2, w * 0.62);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(12, 10, 8, 0.38)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
