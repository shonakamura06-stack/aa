import { formatLongDate } from './calendar';
import { getSiteHost } from './security';
import type { Fechaya, JunteBringCheck, JunteBringItem, JunteMember } from '../types';

export interface InviteCardOptions {
  junte: Fechaya;
  members: JunteMember[];
  bringItems: JunteBringItem[];
  bringChecks: JunteBringCheck[];
  closingNote?: string;
}

const FONT_STACK = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const DISPLAY_FONT_STACK = 'Fraunces, Georgia, "Times New Roman", serif';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:!?]?$/, '')}…`;
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderConfirmedInviteCanvas(
  options: InviteCardOptions,
): Promise<HTMLCanvasElement> {
  const { junte, members, bringItems, bringChecks, closingNote } = options;

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const width = 1080;
  const pad = 56;
  const innerX = pad + 56;
  const innerW = width - (pad + 56) * 2;

  // Measure lines first on a scratch context to compute tight dynamic height (no giant blank bottom!)
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('No se pudo inicializar el lienzo.');

  mctx.font = `700 52px ${DISPLAY_FONT_STACK}`;
  const titleLines = wrapLines(mctx, junte.title, innerW, 2);

  const dateText = junte.confirmed_date
    ? formatLongDate(junte.confirmed_date)
    : 'Fecha por definir';
  const timeText = (junte.confirmed_time || junte.time_hint || '').trim();
  const locText = (junte.location_hint || '').trim();
  const addrText = (junte.location_address || '').trim();
  const hasWhere = Boolean(locText || addrText);

  const detailRowCount = (timeText ? 1 : 0) + (locText ? 1 : 0) + (addrText ? 1 : 0);
  const infoBoxHeight = 114 + detailRowCount * 38 + (detailRowCount > 0 ? 18 : 8);

  mctx.font = `400 24px ${FONT_STACK}`;
  const descLines = junte.description.trim()
    ? wrapLines(mctx, junte.description, innerW, 2)
    : [];

  const visibleItems = bringItems.slice(0, 6);
  const hasExtraItems = bringItems.length > visibleItems.length;

  mctx.font = `500 22px ${FONT_STACK}`;
  const noteLines =
    closingNote && closingNote.trim() ? wrapLines(mctx, closingNote.trim(), innerW, 2) : [];

  // Calculate exact content height
  let contentH = 128; // top margin + header pill
  contentH += titleLines.length * 62 + 24;
  contentH += infoBoxHeight + 34;
  if (descLines.length > 0) contentH += descLines.length * 34 + 22;
  if (visibleItems.length > 0) {
    contentH += 34 + visibleItems.length * 66 + (hasExtraItems ? 36 : 12);
  }
  if (noteLines.length > 0) contentH += noteLines.length * 32 + 28;
  contentH += 126; // footer + bottom card padding

  const height = Math.max(640, Math.min(1350, contentH));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo.');

  // Warm paper canvas background
  ctx.fillStyle = '#F6F3EE';
  ctx.fillRect(0, 0, width, height);

  // Subtle top brand bar (warm charcoal + terracotta)
  ctx.fillStyle = '#1C1917';
  ctx.fillRect(0, 0, width, 12);
  ctx.fillStyle = '#B44C2E';
  ctx.fillRect(0, 0, Math.round(width * 0.28), 12);

  // Main elevated warm card
  drawRoundedRect(ctx, pad, 48, width - pad * 2, height - 96, 28);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E3DCD2';
  ctx.stroke();

  let y = 104;

  // Status pill — dynamically measured so text NEVER overflows or collides
  const pillText = '✓  FECHA CONFIRMADA';
  ctx.font = `600 19px ${FONT_STACK}`;
  const pillWidth = Math.ceil(ctx.measureText(pillText).width) + 44;
  drawRoundedRect(ctx, innerX, y, pillWidth, 44, 22);
  ctx.fillStyle = '#DCFCE7';
  ctx.fill();
  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#15803D';
  ctx.fillText(pillText, innerX + 22, y + 29);

  // Brand wordmark on right
  ctx.fillStyle = '#635B52';
  ctx.font = `600 24px ${DISPLAY_FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText('Fechaya', innerX + innerW, y + 30);
  ctx.textAlign = 'left';

  y += 96;

  // Event title
  ctx.fillStyle = '#1C1917';
  ctx.font = `700 52px ${DISPLAY_FONT_STACK}`;
  for (const line of titleLines) {
    ctx.fillText(line, innerX, y);
    y += 62;
  }

  y += 16;

  // Confirmed date highlight box
  drawRoundedRect(ctx, innerX, y, innerW, infoBoxHeight, 20);
  ctx.fillStyle = '#1C1917';
  ctx.fill();

  ctx.fillStyle = '#4ADE80';
  ctx.font = `600 17px ${FONT_STACK}`;
  ctx.fillText(hasWhere ? 'CUÁNDO Y DÓNDE' : 'CUÁNDO', innerX + 34, y + 40);

  ctx.fillStyle = '#FFFDF9';
  ctx.font = `700 34px ${FONT_STACK}`;
  ctx.fillText(dateText, innerX + 34, y + 90);

  ctx.fillStyle = '#D6CFC5';
  ctx.font = `500 23px ${FONT_STACK}`;
  let detailY = y + 130;
  if (timeText) {
    ctx.fillText(`Horario: ${timeText}`, innerX + 34, detailY);
    detailY += 38;
  }
  if (locText) {
    const locLines = wrapLines(ctx, `Lugar: ${locText}`, innerW - 68, 1);
    ctx.fillText(locLines[0] ?? '', innerX + 34, detailY);
    detailY += 38;
  }
  if (addrText) {
    const addrLines = wrapLines(ctx, `Dirección: ${addrText}`, innerW - 68, 1);
    ctx.fillText(addrLines[0] ?? '', innerX + 34, detailY);
  }

  y += infoBoxHeight + 34;

  // Description if present
  if (descLines.length > 0) {
    ctx.fillStyle = '#4B453E';
    ctx.font = `400 24px ${FONT_STACK}`;
    for (const line of descLines) {
      ctx.fillText(line, innerX, y);
      y += 34;
    }
    y += 20;
  }

  // Bring checklist section
  if (visibleItems.length > 0) {
    ctx.fillStyle = '#635B52';
    ctx.font = `600 17px ${FONT_STACK}`;
    ctx.fillText('QUÉ LLEVAR', innerX, y);
    y += 24;

    const memberNames = new Map(members.map((m) => [m.user_id, m.profile.display_name]));
    const checksMap = new Map<string, string[]>();
    for (const c of bringChecks) {
      const list = checksMap.get(c.item_id) ?? [];
      list.push(memberNames.get(c.user_id) ?? 'Integrante');
      checksMap.set(c.item_id, list);
    }

    for (const item of visibleItems) {
      const assignees = checksMap.get(item.id) ?? [];
      drawRoundedRect(ctx, innerX, y, innerW, 56, 12);
      ctx.fillStyle = assignees.length > 0 ? '#DCFCE7' : '#F1ECE4';
      ctx.fill();
      ctx.strokeStyle = assignees.length > 0 ? '#22C55E' : '#E3DCD2';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = assignees.length > 0 ? '#15803D' : '#635B52';
      ctx.font = `700 21px ${FONT_STACK}`;
      ctx.fillText(assignees.length > 0 ? '✓' : '○', innerX + 20, y + 36);

      ctx.fillStyle = '#1C1917';
      ctx.font = `600 21px ${FONT_STACK}`;
      const labelLine = wrapLines(ctx, item.label, innerW * 0.54, 1)[0] ?? item.label;
      ctx.fillText(labelLine, innerX + 52, y + 36);

      if (assignees.length > 0) {
        ctx.fillStyle = '#15803D';
        ctx.font = `500 19px ${FONT_STACK}`;
        ctx.textAlign = 'right';
        const who = wrapLines(ctx, assignees.join(', '), innerW * 0.34, 1)[0] ?? '';
        ctx.fillText(who, innerX + innerW - 20, y + 36);
        ctx.textAlign = 'left';
      }

      y += 66;
    }

    if (hasExtraItems) {
      ctx.fillStyle = '#635B52';
      ctx.font = `500 19px ${FONT_STACK}`;
      const rest = bringItems.length - visibleItems.length;
      ctx.fillText(`+ ${rest} ${rest === 1 ? 'elemento más' : 'elementos más'} en la lista`, innerX, y + 14);
      y += 34;
    }
  }

  // Closing note
  if (noteLines.length > 0) {
    y += 10;
    ctx.fillStyle = '#4B453E';
    ctx.font = `500 22px ${FONT_STACK}`;
    for (const line of noteLines) {
      ctx.fillText(line, innerX, y);
      y += 32;
    }
  }

  // Clean footer with proper pluralization
  const footerY = height - 88;
  ctx.strokeStyle = '#E3DCD2';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 34);
  ctx.lineTo(innerX + innerW, footerY - 34);
  ctx.stroke();

  const countLabel = `${members.length} ${members.length === 1 ? 'integrante' : 'integrantes'}`;
  ctx.fillStyle = '#635B52';
  ctx.font = `500 19px ${FONT_STACK}`;
  ctx.fillText(`${countLabel} · ${getSiteHost()}`, innerX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#635B52';
  ctx.font = `500 18px ${FONT_STACK}`;
  ctx.fillText('Hecho con Fechaya', innerX + innerW, footerY);
  ctx.textAlign = 'left';

  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo generar la imagen PNG.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
