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
    // Crisp dark charcoal board matching the intro room (no brown/yellow wash)
    ctx.fillStyle = '#14161C';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle hairline architectural grid
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.045)';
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

    // Thin cream outer border
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.32)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    // Header: cream Oswald title + small amber Special Elite case tag
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F2EFE6';
    ctx.font = 'bold 48px Oswald, sans-serif';
    ctx.fillText('MUSÉE LUMIÈRE · FLOOR PLAN', canvas.width / 2, 74);

    ctx.fillStyle = '#F2B33D';
    ctx.font = '21px "Special Elite", monospace';
    ctx.fillText(`CASE ${STORY_CASE.crime.id}`, canvas.width / 2, 118);

    const scaleX = (x: number) => 86 + (x / 800) * 852;
    const scaleY = (y: number) => 152 + (y / 420) * 432;
    const locMap = new Map(STORY_CASE.locations.map((l) => [l.id, l]));

    // Room boxes drawn in thin cream lines (Grand Gallery outlined in red)
    for (const loc of STORY_CASE.locations) {
      const lx = scaleX(loc.x);
      const ly = scaleY(loc.y);
      const rw = (loc.roomW / 800) * 852;
      const rh = (loc.roomH / 420) * 432;
      const isCrime = loc.id === 'grand-gallery';
      ctx.fillStyle = isCrime ? 'rgba(229, 72, 77, 0.14)' : '#1a1d26';
      ctx.strokeStyle = isCrime ? '#E5484D' : 'rgba(242, 239, 230, 0.8)';
      ctx.lineWidth = isCrime ? 4 : 2.2;
      ctx.fillRect(lx - rw / 2, ly - rh / 2, rw, rh);
      ctx.strokeRect(lx - rw / 2, ly - rh / 2, rw, rh);
    }

    // Dashed amber walking routes
    ctx.save();
    ctx.setLineDash([12, 8]);
    ctx.strokeStyle = '#F2B33D';
    ctx.lineWidth = 3.5;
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

    // Walking times in Special Elite inside small cream tags
    ctx.font = 'bold 18px "Special Elite", monospace';
    for (const route of STORY_CASE.routes) {
      const from = locMap.get(route.from);
      const to = locMap.get(route.to);
      if (!from || !to) continue;
      const mx = (scaleX(from.x) + scaleX(to.x)) / 2;
      const my =
        (scaleY(from.y) + scaleY(to.y)) / 2 +
        (route.id === 'kitchen-gallery' || route.id === 'dock-gallery' ? -18 : 0);
      const label = `${route.minutes} min`;
      const tagW = 78;
      const tagH = 28;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(mx - tagW / 2 + 2, my - tagH / 2 + 3, tagW, tagH);
      ctx.fillStyle = '#F2EFE6';
      ctx.fillRect(mx - tagW / 2, my - tagH / 2, tagW, tagH);
      ctx.fillStyle = '#14161C';
      ctx.fillText(label, mx, my + 2);
    }

    // Room names in bold cream Oswald + red pushpin on Grand Gallery
    for (const loc of STORY_CASE.locations) {
      const lx = scaleX(loc.x);
      const ly = scaleY(loc.y);
      const isCrime = loc.id === 'grand-gallery';

      ctx.fillStyle = '#F2EFE6';
      ctx.font = 'bold 24px Oswald, sans-serif';
      ctx.fillText(loc.name.toUpperCase(), lx, isCrime ? ly - 24 : ly - 14);

      if (isCrime) {
        // Red pushpin marking the Grand Gallery theft site
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.arc(lx + 2, ly + 8, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E5484D';
        ctx.beginPath();
        ctx.arc(lx, ly + 6, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f9b9bb';
        ctx.beginPath();
        ctx.arc(lx - 3, ly + 3, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#F2EFE6';
        ctx.beginPath();
        ctx.arc(lx, ly + 10, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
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
    // Dark charcoal case board matching the floor plan and intro room (no brown cork)
    ctx.fillStyle = '#14161C';
    ctx.fillRect(0, 0, w, h);

    // Subtle hairline backing border & grid
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    // Header
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F2B33D';
    ctx.font = '18px "Special Elite", monospace';
    ctx.fillText(`CASE ${STORY_CASE.crime.id} · INVESTIGATION BOARD`, w / 2, 50);
    ctx.fillStyle = '#F2EFE6';
    ctx.font = 'bold 34px Oswald, sans-serif';
    ctx.fillText('THE MONA LISA SWITCH', w / 2, 86);

    const drawPin = (px: number, py: number) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.arc(px + 2, py + 3, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E5484D';
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8bbbd';
      ctx.beginPath();
      ctx.arc(px - 2.5, py - 2.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawSilhouetteCard = (
      cx: number,
      cy: number,
      rot: number,
      label: string,
      sub: string
    ) => {
      const cw = 186;
      const ch = 202;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(-cw / 2 + 6, -ch / 2 + 8, cw, ch);
      ctx.fillStyle = '#F2EFE6';
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);

      // Blank suspect photo frame
      ctx.fillStyle = '#1b1f29';
      ctx.fillRect(-cw / 2 + 12, -ch / 2 + 22, cw - 24, 126);
      // Blocky head-and-shoulders silhouette
      ctx.fillStyle = '#333a49';
      ctx.fillRect(-26, -ch / 2 + 44, 52, 50);
      ctx.fillRect(-48, -ch / 2 + 98, 96, 50);

      // Small question mark glyph
      ctx.fillStyle = 'rgba(242, 239, 230, 0.55)';
      ctx.font = 'bold 28px Oswald, sans-serif';
      ctx.fillText('?', 0, -ch / 2 + 72);

      // Cream label below photo
      ctx.fillStyle = '#14161C';
      ctx.font = 'bold 18px Oswald, sans-serif';
      ctx.fillText(label, 0, ch / 2 - 34);
      ctx.fillStyle = '#575d69';
      ctx.font = '13px "Special Elite", monospace';
      ctx.fillText(sub, 0, ch / 2 - 14);
      ctx.restore();
    };

    // Pin anchors for the 4 main cards
    const pEmptyFrame: [number, number] = [245, 134];
    const pNote: [number, number] = [772, 134];
    const pSuspect1: [number, number] = [318, 336];
    const pSuspect2: [number, number] = [712, 336];

    // 1. Mona Lisa Empty Frame card (upper-left)
    ctx.save();
    ctx.translate(245, 224);
    ctx.rotate(-0.04);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-130 + 6, -96 + 8, 260, 192);
    ctx.fillStyle = '#F2EFE6';
    ctx.fillRect(-130, -96, 260, 192);
    // Dark wall inside card
    ctx.fillStyle = '#181c26';
    ctx.fillRect(-114, -74, 228, 126);
    // Empty ornate frame outline in amber
    ctx.strokeStyle = '#F2B33D';
    ctx.lineWidth = 6;
    ctx.strokeRect(-58, -58, 116, 94);
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.35)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-48, -48, 96, 74);
    ctx.setLineDash([]);
    // Red STOLEN stamp angled inside the empty frame
    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(-0.18);
    ctx.strokeStyle = '#E5484D';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-42, -14, 84, 28);
    ctx.fillStyle = '#E5484D';
    ctx.font = 'bold 17px Oswald, sans-serif';
    ctx.fillText('STOLEN', 0, 2);
    ctx.restore();
    ctx.fillStyle = '#14161C';
    ctx.font = 'bold 18px Oswald, sans-serif';
    ctx.fillText('MONA LISA · EMPTY FRAME', 0, 74);
    ctx.restore();

    // 2. 23:10 "Forgery Spotted" cream note card (upper-right)
    ctx.save();
    ctx.translate(772, 214);
    ctx.rotate(0.035);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-142 + 6, -86 + 8, 284, 172);
    ctx.fillStyle = '#F2EFE6';
    ctx.fillRect(-142, -86, 284, 172);
    ctx.fillStyle = '#E5484D';
    ctx.fillRect(-142, -86, 284, 8);
    ctx.font = 'bold 26px Oswald, sans-serif';
    ctx.fillText('23:10 · FORGERY SPOTTED', 0, -40);
    ctx.fillStyle = '#1c1f26';
    ctx.font = '16px "Special Elite", monospace';
    ctx.fillText('Varnish wrong on gallery wall.', 0, 2);
    ctx.fillText('Original canvas is missing.', 0, 28);
    ctx.fillStyle = '#5a606c';
    ctx.font = '14px "Special Elite", monospace';
    ctx.fillText('GRAND GALLERY · RESTORER LOG', 0, 62);
    ctx.restore();

    // 3 & 4. Blank silhouette cards for both suspects (lower row)
    drawSilhouetteCard(318, 434, 0.03, 'SUSPECT 01', 'CATERING STAFF');
    drawSilhouetteCard(712, 434, -0.03, 'SUSPECT 02', 'LEO · CATERING');

    // Center cream timeline mini tag linking the crime & suspects
    ctx.save();
    ctx.translate(514, 240);
    ctx.rotate(-0.02);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(-66 + 3, -24 + 4, 132, 48);
    ctx.fillStyle = '#F2EFE6';
    ctx.fillRect(-66, -24, 132, 48);
    ctx.fillStyle = '#14161C';
    ctx.font = 'bold 16px "Special Elite", monospace';
    ctx.fillText('21:38 – 21:55', 0, -5);
    ctx.fillStyle = '#E5484D';
    ctx.font = '13px "Special Elite", monospace';
    ctx.fillText('SWITCH WINDOW', 0, 14);
    ctx.restore();

    const pCenter: [number, number] = [514, 222];

    // Taut red string connecting empty frame, forgery note, switch tag, and both suspects
    ctx.strokeStyle = '#E5484D';
    ctx.lineWidth = 3.5;
    const links: [[number, number], [number, number]][] = [
      [pEmptyFrame, pCenter],
      [pCenter, pNote],
      [pEmptyFrame, pSuspect1],
      [pNote, pSuspect2],
      [pCenter, pSuspect1],
      [pCenter, pSuspect2],
      [pSuspect1, pSuspect2],
    ];
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    // Crisp red pushpins on top of every string junction
    drawPin(pEmptyFrame[0], pEmptyFrame[1]);
    drawPin(pNote[0], pNote[1]);
    drawPin(pCenter[0], pCenter[1]);
    drawPin(pSuspect1[0], pSuspect1[1]);
    drawPin(pSuspect2[0], pSuspect2[1]);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
