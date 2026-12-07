import { formatLongDate } from './calendar';
import {
  MOMENT_EXTRA_LINE_HEIGHT,
  MOMENT_LINE_HEIGHT,
  MOMENT_NOTE_HEIGHT,
  MOMENT_ROW_GAP,
  MOMENT_SECTION_GAP,
  MOMENT_SECTION_HEADER,
  cardMomentsHeight,
  layoutCardMoments,
  type CardMomentsLayout,
  type MomentFont,
} from './inviteMoments';
import { getSiteHost } from './security';
import { formatTimeRange } from './timeZone';
import type { Fechaya, JunteBringCheck, JunteBringItem, JunteMember, JunteMoment } from '../types';

export interface InviteCardOptions {
  junte: Fechaya;
  members: JunteMember[];
  bringItems: JunteBringItem[];
  bringChecks: JunteBringCheck[];
  closingNote?: string;
  /** Momentos del junte; la tarjeta muestra unos pocos y resume el resto. */
  moments?: JunteMoment[];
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
  const moments = options.moments ?? [];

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
  const rangeText = formatTimeRange(junte.starts_at, junte.ends_at);
  const placeLabel = String(junte.place_label ?? '').trim();
  const timeText =
    rangeText && placeLabel
      ? `${rangeText} · ${placeLabel}`
      : rangeText || (junte.confirmed_time || junte.time_hint || '').trim();
  const locText = (junte.location_hint || '').trim();
  const addrText = (junte.location_address || '').trim();
  const hasWhere = Boolean(locText || addrText);

  mctx.font = `500 23px ${FONT_STACK}`;
  const timeLines = timeText ? wrapLines(mctx, `Horario: ${timeText}`, innerW - 68, 2) : [];
  const detailRowCount = timeLines.length + (locText ? 1 : 0) + (addrText ? 1 : 0);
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

  // Momentos: se mide con la misma tipografía con la que se dibujan.
  const measureMoment = (text: string, font: MomentFont): number => {
    mctx.font =
      font === 'time'
        ? `700 23px ${FONT_STACK}`
        : font === 'title'
          ? `600 21px ${FONT_STACK}`
          : `500 19px ${FONT_STACK}`;
    return mctx.measureText(text).width;
  };
  const layoutFor = (limit: number): CardMomentsLayout =>
    layoutCardMoments(moments, { maxWidth: innerW, measure: measureMoment, maxMoments: limit });

  // Modelo de cursor: reproduce EXACTAMENTE los avances del dibujo de abajo.
  // Así el alto reservado para el pie siempre alcanza, haya o no momentos.
  const TOP_Y = 104;
  const PILL_BLOCK = 96;
  const TITLE_GAP = 16;
  const INFO_GAP = 34;
  const DESC_GAP = 20;
  const BRING_HEADER = 24;
  const BRING_ROW = 66;
  const BRING_MORE = 34;
  const NOTE_GAP = 10;
  const NOTE_LINE = 32;
  // Aire bajo el último texto antes del separador del pie. El separador vive en
  // `height - 122`, así que este valor deja 48 px de separación real.
  const FOOTER_RESERVE = 170;
  // Solo se usa para decidir cuántos momentos entran. Nunca para recortar el
  // alto por debajo del contenido: el pie se reserva primero y el lienzo crece.
  const MAX_CARD_HEIGHT = 1800;

  let baseBottom = TOP_Y + PILL_BLOCK;
  baseBottom += titleLines.length * 62 + TITLE_GAP;
  baseBottom += infoBoxHeight + INFO_GAP;
  if (descLines.length > 0) baseBottom += descLines.length * 34 + DESC_GAP;
  if (visibleItems.length > 0) {
    baseBottom += BRING_HEADER + visibleItems.length * BRING_ROW;
    if (hasExtraItems) baseBottom += BRING_MORE;
  }
  if (noteLines.length > 0) baseBottom += NOTE_GAP + noteLines.length * NOTE_LINE;

  let momentLayout = layoutFor(0);
  let contentBottom = baseBottom + cardMomentsHeight(momentLayout);
  for (let limit = Math.min(moments.length, 3); limit > 0; limit -= 1) {
    const candidate = layoutFor(limit);
    const candidateBottom = baseBottom + cardMomentsHeight(candidate);
    if (candidateBottom + FOOTER_RESERVE <= MAX_CARD_HEIGHT) {
      momentLayout = candidate;
      contentBottom = candidateBottom;
      break;
    }
  }

  const height = Math.max(640, Math.ceil(contentBottom + FOOTER_RESERVE));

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
  for (const line of timeLines) {
    ctx.fillText(line, innerX + 34, detailY);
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

  // Momentos: solo unos pocos en la imagen; el resto se resume.
  if (momentLayout.rows.length > 0 || momentLayout.moreLabel) {
    ctx.fillStyle = '#635B52';
    ctx.font = `600 17px ${FONT_STACK}`;
    ctx.fillText('MOMENTOS', innerX, y);
    y += MOMENT_SECTION_HEADER;

    for (const row of momentLayout.rows) {
      const titleX = innerX + row.timeWidth + 18;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#B44C2E';
      ctx.font = `700 23px ${FONT_STACK}`;
      ctx.fillText(row.time, innerX, y + 19);

      ctx.fillStyle = '#1C1917';
      ctx.font = `600 21px ${FONT_STACK}`;
      row.titleLines.forEach((line, index) => {
        ctx.fillText(line, titleX, y + 19 + index * MOMENT_EXTRA_LINE_HEIGHT);
      });

      let rowBottom = y + MOMENT_LINE_HEIGHT + Math.max(0, row.titleLines.length - 1) * MOMENT_EXTRA_LINE_HEIGHT;
      if (row.noteLine) {
        ctx.fillStyle = '#635B52';
        ctx.font = `500 19px ${FONT_STACK}`;
        ctx.fillText(row.noteLine, titleX, rowBottom + 20);
        rowBottom += MOMENT_NOTE_HEIGHT;
      }

      y = rowBottom + MOMENT_ROW_GAP;
    }

    if (momentLayout.moreLabel) {
      ctx.fillStyle = '#635B52';
      ctx.font = `500 19px ${FONT_STACK}`;
      ctx.fillText(momentLayout.moreLabel, innerX, y + 8);
      y += MOMENT_LINE_HEIGHT;
    }

    y += MOMENT_SECTION_GAP;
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
