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
    ctx.font = 'bold 58px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MUSEUM FLOOR PLAN', canvas.width / 2, 74);

    ctx.fillStyle = '#F2B33D';
    ctx.font = '21px "Special Elite", monospace';
    ctx.fillText(
      `MUSÉE LUMIÈRE · PARIS · CASE ${STORY_CASE.crime.id}`,
      canvas.width / 2,
      122
    );

    const scaleX = (x: number) => 92 + (x / 800) * 840;
    const scaleY = (y: number) => 165 + (y / 420) * 410;
    const locMap = new Map(STORY_CASE.locations.map((l) => [l.id, l]));

    // Architectural room footprints
    for (const loc of STORY_CASE.locations) {
      const lx = scaleX(loc.x);
      const ly = scaleY(loc.y);
      const rw = (loc.roomW / 800) * 840;
      const rh = (loc.roomH / 420) * 410;
      const isCrime = loc.id === 'grand-gallery';
      ctx.fillStyle = isCrime ? 'rgba(229, 72, 77, 0.16)' : 'rgba(26, 32, 44, 0.85)';
      ctx.strokeStyle = isCrime ? '#E5484D' : 'rgba(242, 179, 61, 0.65)';
      ctx.lineWidth = isCrime ? 3.5 : 2.2;
      ctx.fillRect(lx - rw / 2, ly - rh / 2, rw, rh);
      ctx.strokeRect(lx - rw / 2, ly - rh / 2, rw, rh);
    }

    // Dashed routes
    ctx.save();
    ctx.setLineDash([12, 9]);
    ctx.strokeStyle = 'rgba(242, 179, 61, 0.68)';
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
    ctx.font = 'bold 19px "Special Elite", monospace';
    for (const route of STORY_CASE.routes) {
      const from = locMap.get(route.from);
      const to = locMap.get(route.to);
      if (!from || !to) continue;
      const mx = (scaleX(from.x) + scaleX(to.x)) / 2;
      const my =
        (scaleY(from.y) + scaleY(to.y)) / 2 +
        (route.id === 'kitchen-gallery' || route.id === 'dock-gallery' ? -18 : 0);
      ctx.fillStyle = '#121620';
      ctx.fillRect(mx - 36, my - 15, 72, 30);
      ctx.strokeStyle = '#F2B33D';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx - 36, my - 15, 72, 30);
      ctx.fillStyle = '#F2EFE6';
      ctx.fillText(`${route.minutes} min`, mx, my + 2);
    }

    // Location markers
    for (const loc of STORY_CASE.locations) {
      const lx = scaleX(loc.x);
      const ly = scaleY(loc.y);
      const color = loc.id === 'grand-gallery' ? '#E5484D' : '#F2B33D';

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx, ly, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F2EFE6';
      ctx.font = 'bold 21px Oswald, sans-serif';
      ctx.fillText(loc.name.toUpperCase(), lx, ly - 22);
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
 * Generates a subtle single diagonal reflection streak texture for the clear 6 m
 * Hall observation glass so the pane reads unmistakably as glass without blurring
 * or obscuring the brightly lit interrogation room behind it.
 *
 * @returns Transparent `THREE.CanvasTexture` with one faint diagonal highlight streak.
 */
export function createGlassStreakTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createGlassStreakTexture', {});
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Very faint cool glass edge vignette
    ctx.fillStyle = 'rgba(165, 200, 232, 0.05)';
    ctx.fillRect(0, 0, w, h);

    // Single subtle diagonal specular reflection streak across the pane
    ctx.save();
    ctx.translate(w * 0.32, h * 0.5);
    ctx.rotate(-0.42);
    const streak = ctx.createLinearGradient(-90, 0, 90, 0);
    streak.addColorStop(0, 'rgba(232, 242, 255, 0)');
    streak.addColorStop(0.42, 'rgba(232, 242, 255, 0.085)');
    streak.addColorStop(0.5, 'rgba(248, 251, 255, 0.145)');
    streak.addColorStop(0.58, 'rgba(232, 242, 255, 0.075)');
    streak.addColorStop(1, 'rgba(232, 242, 255, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(-90, -h, 180, h * 2);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a smooth, softly blurred dark tinted-glass texture for the interior
 * one-way mirror face, avoiding pixelated real-time reflector artifacts while still
 * conveying a faint ambient room glow across the dark glass.
 *
 * @returns Smooth `THREE.CanvasTexture` for the interrogation room one-way mirror.
 */
export function createBlurredMirrorTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createBlurredMirrorTexture', {});
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep cool slate-navy gradient base
    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#0f1520');
    base.addColorStop(0.52, '#192232');
    base.addColorStop(1, '#0d121b');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Very soft blurred warm hint of the overhead hanging lamp
    const lampGlow = ctx.createRadialGradient(w * 0.56, h * 0.24, 6, w * 0.56, h * 0.34, 175);
    lampGlow.addColorStop(0, 'rgba(242, 190, 105, 0.14)');
    lampGlow.addColorStop(0.45, 'rgba(180, 150, 96, 0.055)');
    lampGlow.addColorStop(1, 'rgba(15, 21, 32, 0)');
    ctx.fillStyle = lampGlow;
    ctx.fillRect(0, 0, w, h);

    // Faint blurred horizontal desk-plane sheen along the lower band
    const tableSheen = ctx.createLinearGradient(0, h * 0.58, 0, h);
    tableSheen.addColorStop(0, 'rgba(120, 145, 180, 0)');
    tableSheen.addColorStop(0.55, 'rgba(120, 145, 180, 0.065)');
    tableSheen.addColorStop(1, 'rgba(12, 16, 24, 0.22)');
    ctx.fillStyle = tableSheen;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    // Wide soft diagonal glass reflection band
    ctx.save();
    ctx.translate(w * 0.28, h * 0.5);
    ctx.rotate(-0.36);
    const band = ctx.createLinearGradient(-110, 0, 110, 0);
    band.addColorStop(0, 'rgba(200, 220, 245, 0)');
    band.addColorStop(0.5, 'rgba(200, 220, 245, 0.07)');
    band.addColorStop(1, 'rgba(200, 220, 245, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(-110, -h, 220, h * 2);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a vintage round police-station wall clock dial texture (`10:15`).
 *
 * @returns `THREE.CanvasTexture` for the Hall wall clock face.
 */
export function createWallClockTexture(): THREE.CanvasTexture {
  logCall('stationTextures.createWallClockTexture', {});
  const size = 256;
  const r = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Aged cream dial
    ctx.beginPath();
    ctx.arc(r, r, r - 6, 0, Math.PI * 2);
    ctx.fillStyle = '#E6DFCE';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#1E2430';
    ctx.stroke();

    // Inner hairline ring
    ctx.beginPath();
    ctx.arc(r, r, r - 20, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(26, 30, 39, 0.35)';
    ctx.stroke();

    // Hour tick marks & major numerals
    for (let i = 0; i < 12; i += 1) {
      const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const major = i % 3 === 0;
      const inner = major ? r - 36 : r - 28;
      const outer = r - 16;
      ctx.strokeStyle = '#1A1E27';
      ctx.lineWidth = major ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(r + Math.cos(ang) * inner, r + Math.sin(ang) * inner);
      ctx.lineTo(r + Math.cos(ang) * outer, r + Math.sin(ang) * outer);
      ctx.stroke();
    }

    ctx.fillStyle = '#242934';
    ctx.font = 'bold 22px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', r, r - 66);
    ctx.fillText('3', r + 68, r);
    ctx.fillText('6', r, r + 68);
    ctx.fillText('9', r - 68, r);

    // Hour hand (~10:15)
    ctx.strokeStyle = '#151820';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r, r);
    ctx.lineTo(r - 42, r - 24);
    ctx.stroke();

    // Minute hand (:15)
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(r, r);
    ctx.lineTo(r + 62, r - 4);
    ctx.stroke();

    // Brass center cap
    ctx.beginPath();
    ctx.arc(r, r, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#B88428';
    ctx.fill();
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

    // Pinned Polaroid photos & Musée Lumière case cards
    const cards: { x: number; y: number; cw: number; ch: number; rot: number; label: string; dark?: boolean }[] = [
      { x: 95, y: 78, cw: 170, ch: 185, rot: -0.05, label: 'GRAND GALLERY', dark: true },
      { x: 355, y: 65, cw: 185, ch: 135, rot: 0.04, label: 'KEYCARD 21:41' },
      { x: 625, y: 80, cw: 165, ch: 185, rot: -0.03, label: 'KITCHEN 21:38', dark: true },
      { x: 830, y: 120, cw: 150, ch: 150, rot: 0.07, label: 'TERRACE 21:45' },
      { x: 185, y: 315, cw: 195, ch: 145, rot: 0.03, label: 'CELLAR LOG' },
      { x: 470, y: 295, cw: 180, ch: 195, rot: -0.04, label: 'MONA LISA', dark: true },
      { x: 745, y: 330, cw: 190, ch: 145, rot: 0.02, label: 'DOCK CRATE 21:55' },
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
