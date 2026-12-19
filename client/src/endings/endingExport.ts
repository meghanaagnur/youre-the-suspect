/**
 * Ending PNG Canvas Exporters (`client/src/endings/endingExport.ts`)
 *
 * Feature:
 *   Pure client-side HTML5 Canvas generators that export downloadable PNG souvenirs
 *   matching the Mugshot Wall (ARRESTED ending) and LE COURRIER DE PARIS front page
 *   (WALK FREE ending).
 *
 * Use cases:
 *   - Format consistent placard (`DD.MM.YYYY`) and broadsheet newspaper dates.
 *   - Trigger instant browser downloads from `DOWNLOAD MUGSHOT` and `SAVE FRONT PAGE`
 *     / `DOWNLOAD FRONT PAGE` buttons with zero external dependencies.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

/** Options for rendering and downloading the mugshot PNG. */
export interface MugshotExportOptions {
  playerName: string;
  dateStr: string;
  caseCode: string;
  /** Optional real or 3D-fallback mugshot portrait data URL (never logged). */
  portraitDataUrl?: string | null;
}

/** Options for rendering and downloading the newspaper front page PNG. */
export interface NewspaperExportOptions {
  dateLine: string;
  closingLine: string;
  suspicion: number;
  contradictionsCount: number;
  knockSummary: string;
}

/**
 * Formats a `Date` object as `DD.MM.YYYY` for the Préfecture de Police booking placard.
 *
 * @param date - Date instance (defaults to today).
 * @returns Placard date string like `"19.12.2026"`.
 */
export function formatPlacardDate(date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
}

/**
 * Formats a `Date` object into an uppercase Parisian newspaper dateline.
 *
 * @param date - Date instance (defaults to today).
 * @returns Uppercase dateline like `"PARIS · SATURDAY, 19 DECEMBER 2026"`.
 */
export function formatNewspaperDate(date = new Date()): string {
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' }).toUpperCase();
  const day = date.getDate();
  const month = date.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase();
  const year = date.getFullYear();
  return `PARIS · ${weekday}, ${day} ${month} ${year}`;
}

/**
 * Wraps plain text across multiple canvas lines within `maxWidth` pixels.
 *
 * @param ctx - Active 2D canvas rendering context.
 * @param text - Paragraph text to wrap.
 * @param maxWidth - Maximum pixel width per line.
 * @returns Array of wrapped line strings.
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

/**
 * Triggers a PNG file download from a canvas element.
 *
 * @param canvas - Rendered HTML5 canvas element.
 * @param filename - Suggested download filename.
 */
function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Loads an image data URL into an `HTMLImageElement` for canvas compositing.
 *
 * @param src - In-memory image data URL.
 * @returns Loaded `HTMLImageElement` or `null` on failure.
 */
function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Renders and downloads the composed Préfecture de Police mugshot wall
 * (height chart + portrait + placard) as a crisp PNG.
 *
 * @param options - Player name, formatted date, case placard code, and optional portrait data URL.
 */
export async function downloadMugshotPng(options: MugshotExportOptions): Promise<void> {
  logCall('endingExport.downloadMugshotPng', {
    playerName: options.playerName,
    dateStr: options.dateStr,
    caseCode: options.caseCode,
    hasPortrait: Boolean(options.portraitDataUrl),
  });
  const width = 1200;
  const height = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Stone-cream mugshot backdrop.
  ctx.fillStyle = '#ddd6c5';
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal height chart lines (190 down to 80).
  const marks = [190, 180, 170, 160, 150, 140, 130, 120, 110, 100, 90, 80];
  const topY = 120;
  const stepY = 112;
  ctx.strokeStyle = 'rgba(28, 30, 36, 0.28)';
  ctx.lineWidth = 2;
  ctx.font = '600 28px "Oswald", sans-serif';
  ctx.fillStyle = '#2a2d34';

  marks.forEach((mark, idx) => {
    const y = topY + idx * stepY;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillText(String(mark), 36, y - 10);
    ctx.textAlign = 'right';
    ctx.fillText(String(mark), width - 36, y - 10);
  });

  // Portrait frame (draws real/3D-fallback mugshot image cover-cropped when available).
  const boxX = 240;
  const boxY = 185;
  const boxW = 720;
  const boxH = 820;
  ctx.fillStyle = '#beb7a6';
  ctx.fillRect(boxX, boxY, boxW, boxH);

  const loadedImg = options.portraitDataUrl
    ? await loadImageForCanvas(options.portraitDataUrl)
    : null;

  if (loadedImg) {
    // Cover-crop top-aligned so head and shoulders stay centered cleanly.
    const imgRatio = loadedImg.width / Math.max(1, loadedImg.height);
    const boxRatio = boxW / boxH;
    let sx = 0;
    let sy = 0;
    let sw = loadedImg.width;
    let sh = loadedImg.height;
    if (imgRatio > boxRatio) {
      sw = loadedImg.height * boxRatio;
      sx = (loadedImg.width - sw) / 2;
    } else {
      sh = loadedImg.width / boxRatio;
      sy = 0;
    }
    ctx.drawImage(loadedImg, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
    ctx.strokeStyle = 'rgba(20, 25, 34, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
  } else {
    // Minimal placeholder silhouette inside portrait frame.
    ctx.fillStyle = '#999282';
    ctx.beginPath();
    ctx.arc(width / 2, boxY + 265, 115, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(width / 2 - 220, boxY + boxH);
    ctx.quadraticCurveTo(width / 2 - 210, boxY + 465, width / 2, boxY + 455);
    ctx.quadraticCurveTo(width / 2 + 210, boxY + 465, width / 2 + 220, boxY + boxH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(24, 27, 34, 0.72)';
    ctx.font = '500 32px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Mugshot (placeholder silhouette)', width / 2, boxY + boxH - 42);
  }

  // Dark navy booking placard.
  const placardX = 180;
  const placardY = 1045;
  const placardW = 840;
  const placardH = 290;
  ctx.fillStyle = '#141922';
  ctx.fillRect(placardX, placardY, placardW, placardH);
  ctx.strokeStyle = '#363d4a';
  ctx.lineWidth = 6;
  ctx.strokeRect(placardX + 3, placardY + 3, placardW - 6, placardH - 6);

  ctx.fillStyle = '#c9ced8';
  ctx.font = '400 28px "Special Elite", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(CONFIG.ENDINGS.PLACARD_DEPARTMENT, width / 2, placardY + 72);

  ctx.fillStyle = '#f2efe6';
  ctx.font = '700 84px "Oswald", sans-serif';
  ctx.fillText(options.playerName.toUpperCase(), width / 2, placardY + 174);

  ctx.fillStyle = '#d4d8e0';
  ctx.font = '400 32px "Special Elite", monospace';
  ctx.fillText(`${options.caseCode} · ${options.dateStr}`, width / 2, placardY + 238);

  const safeSlug = options.playerName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'suspect';
  triggerCanvasDownload(canvas, `mugshot-${safeSlug}.png`);
}

/**
 * Renders and downloads LE COURRIER DE PARIS front page as a crisp PNG.
 *
 * @param options - Dateline, Inspector quote, suspicion score, contradictions, and knock summary.
 */
export function downloadNewspaperPng(options: NewspaperExportOptions): void {
  logCall('endingExport.downloadNewspaperPng', {
    suspicion: options.suspicion,
    contradictionsCount: options.contradictionsCount,
  });

  const width = 1600;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Off-white aged broadsheet paper.
  ctx.fillStyle = '#f3ede0';
  ctx.fillRect(0, 0, width, height);

  // Subtle top/bottom margin framing.
  const padX = 76;
  ctx.fillStyle = '#3a3833';
  ctx.font = '400 26px "Special Elite", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(options.dateLine, padX, 74);
  ctx.textAlign = 'right';
  ctx.fillText(CONFIG.ENDINGS.NEWSPAPER_EDITION, width - padX, 74);

  // Heavy masthead rule.
  ctx.strokeStyle = '#14171d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(padX, 94);
  ctx.lineTo(width - padX, 94);
  ctx.stroke();

  // Masthead title.
  ctx.fillStyle = '#111419';
  ctx.font = '700 76px "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(CONFIG.ENDINGS.NEWSPAPER_NAME, width / 2, 178);

  // Thin divider under masthead.
  ctx.strokeStyle = 'rgba(20, 23, 29, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, 200);
  ctx.lineTo(width - padX, 200);
  ctx.stroke();

  // Giant headline.
  ctx.fillStyle = '#101318';
  ctx.font = '700 84px "Oswald", sans-serif';
  ctx.fillText(CONFIG.ENDINGS.NEWSPAPER_HEADLINE, width / 2, 318);

  // Subhead quote.
  ctx.fillStyle = '#2f3136';
  ctx.font = 'italic 28px "Inter", sans-serif';
  const subhead = `Musée Lumière heist mystery deepens as Inspector Moreau admits: "${options.closingLine}"`;
  const subLines = wrapCanvasText(ctx, subhead, width - padX * 2).slice(0, 2);
  subLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, 386 + idx * 38);
  });

  // Rule below subhead.
  const bodyTop = 450;
  ctx.strokeStyle = 'rgba(20, 23, 29, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, bodyTop - 16);
  ctx.lineTo(width - padX, bodyTop - 16);
  ctx.stroke();

  // Left noir illustration box (two silhouettes + glowing streetlamp).
  const imgW = 860;
  const imgH = 385;
  ctx.fillStyle = '#1b212d';
  ctx.fillRect(padX, bodyTop + 10, imgW, imgH);

  // Streetlamp warm glow.
  const glow = ctx.createRadialGradient(padX + 700, bodyTop + 145, 8, padX + 700, bodyTop + 145, 220);
  glow.addColorStop(0, 'rgba(242, 179, 61, 0.55)');
  glow.addColorStop(1, 'rgba(242, 179, 61, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(padX, bodyTop + 10, imgW, imgH);

  // Ground strip.
  ctx.fillStyle = '#12151c';
  ctx.fillRect(padX, bodyTop + 315, imgW, 80);

  // Lamp post.
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(padX + 692, bodyTop + 70, 14, 290);

  // Two suspect silhouettes.
  const drawPerson = (cx: number) => {
    ctx.fillStyle = '#11141a';
    ctx.beginPath();
    ctx.arc(cx, bodyTop + 135, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(cx - 50, bodyTop + 172, 100, 195, [28, 28, 0, 0]);
    ctx.fill();
  };
  drawPerson(padX + 310);
  drawPerson(padX + 435);

  ctx.fillStyle = '#3a3833';
  ctx.font = '400 24px "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    'The two catering staff leave the Préfecture de Police shortly after midnight.',
    padX,
    bodyTop + 432
  );

  // Right column: FROM THE CASE FILE box.
  const colX = padX + imgW + 54;
  const colW = width - padX - colX;
  ctx.fillStyle = '#8b322e';
  ctx.font = '400 26px "Special Elite", monospace';
  ctx.fillText('FROM THE CASE FILE', colX, bodyTop + 38);

  ctx.fillStyle = '#1a1d24';
  ctx.font = '400 27px "Inter", sans-serif';
  ctx.fillText(`Final suspicion: ${options.suspicion} / 100`, colX, bodyTop + 86);
  ctx.fillText(`Contradictions caught: ${options.contradictionsCount}`, colX, bodyTop + 128);

  ctx.font = '400 25px "Inter", sans-serif';
  const knockLines = wrapCanvasText(ctx, options.knockSummary, colW);
  let cursorY = bodyTop + 176;
  knockLines.forEach((line) => {
    ctx.fillText(line, colX, cursorY);
    cursorY += 34;
  });

  cursorY += 20;
  ctx.font = 'italic 25px "Inter", sans-serif';
  const quoteLines = wrapCanvasText(
    ctx,
    `"${options.closingLine}" — Inspector Moreau`,
    colW
  ).slice(0, 5);
  quoteLines.forEach((line) => {
    ctx.fillText(line, colX, cursorY);
    cursorY += 35;
  });

  // Footer divider + teaser.
  ctx.strokeStyle = '#14171d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX, height - 104);
  ctx.lineTo(width - padX, height - 104);
  ctx.stroke();

  ctx.fillStyle = '#14171d';
  ctx.font = '700 32px "Oswald", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('INSIDE: WHO REALLY SWAPPED THE MONA LISA?', padX, height - 52);
  ctx.textAlign = 'right';
  ctx.fillText('THE TRUTH · PAGE 2 →', width - padX, height - 52);

  triggerCanvasDownload(canvas, 'le-courrier-de-paris-front-page.png');
}
