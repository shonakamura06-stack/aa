import { formatLongDate } from './calendar';
import { getSiteHost } from './security';
import type { Junte, JunteBringCheck, JunteBringItem, JunteMember } from '../types';

export interface InviteCardOptions {
  junte: Junte;
  members: JunteMember[];
  bringItems: JunteBringItem[];
  bringChecks: JunteBringCheck[];
  closingNote?: string;
}

const FONT_STACK = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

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
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo.');

  // Crisp light minimalist background
  ctx.fillStyle = '#F7F8FA';
  ctx.fillRect(0, 0, width, height);

  // Subtle top accent gradient bar
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#111827');
  grad.addColorStop(0.55, '#2563EB');
  grad.addColorStop(1, '#16A34A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 14);

  // Main elevated white card
  const pad = 64;
  drawRoundedRect(ctx, pad, 64, width - pad * 2, height - 128, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  const innerX = pad + 56;
  const innerW = width - (pad + 56) * 2;
  let y = 136;

  // Status pill
  drawRoundedRect(ctx, innerX, y, 248, 44, 22);
  ctx.fillStyle = '#ECFDF3';
  ctx.fill();
  ctx.strokeStyle = '#86EFAC';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#15803D';
  ctx.font = `600 20px ${FONT_STACK}`;
  ctx.fillText('✓  FECHA CONFIRMADA', innerX + 20, y + 29);

  // Brand mark wordmark on right
  ctx.fillStyle = '#64748B';
  ctx.font = `600 22px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText('junte', innerX + innerW, y + 30);
  ctx.textAlign = 'left';

  y += 88;

  // Title
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 54px ${FONT_STACK}`;
  const titleLines = wrapLines(ctx, junte.title, innerW, 2);
  for (const line of titleLines) {
    ctx.fillText(line, innerX, y);
    y += 64;
  }

  y += 12;

  // Confirmed date highlight card
  const dateText = junte.confirmed_date
    ? formatLongDate(junte.confirmed_date)
    : 'Fecha por definir';
  const timeText = junte.confirmed_time || junte.time_hint || '';
  const locText = junte.location_hint || '';
  const addrText = junte.location_address || '';

  const infoBoxHeight = 148 + (locText ? 40 : 0) + (addrText ? 38 : 0);
  drawRoundedRect(ctx, innerX, y, innerW, infoBoxHeight, 22);
  ctx.fillStyle = '#111827';
  ctx.fill();

  ctx.fillStyle = '#4ADE80';
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.fillText('CUÁNDO Y DÓNDE', innerX + 34, y + 42);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 34px ${FONT_STACK}`;
  const capDate = dateText.charAt(0).toUpperCase() + dateText.slice(1);
  ctx.fillText(capDate, innerX + 34, y + 92);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 24px ${FONT_STACK}`;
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

  y += infoBoxHeight + 36;

  // Description if present
  if (junte.description.trim()) {
    ctx.fillStyle = '#475569';
    ctx.font = `400 24px ${FONT_STACK}`;
    const descLines = wrapLines(ctx, junte.description, innerW, 2);
    for (const line of descLines) {
      ctx.fillText(line, innerX, y);
      y += 34;
    }
    y += 20;
  }

  // Bring checklist section
  if (bringItems.length > 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText('QUÉ LLEVAR', innerX, y);
    y += 28;

    const memberNames = new Map(members.map((m) => [m.user_id, m.profile.display_name]));
    const checksMap = new Map<string, string[]>();
    for (const c of bringChecks) {
      const list = checksMap.get(c.item_id) ?? [];
      list.push(memberNames.get(c.user_id) ?? 'Miembro');
      checksMap.set(c.item_id, list);
    }

    const visibleItems = bringItems.slice(0, 6);
    for (const item of visibleItems) {
      const assignees = checksMap.get(item.id) ?? [];
      drawRoundedRect(ctx, innerX, y, innerW, 56, 14);
      ctx.fillStyle = assignees.length > 0 ? '#ECFDF3' : '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = assignees.length > 0 ? '#86EFAC' : '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = assignees.length > 0 ? '#15803D' : '#94A3B8';
      ctx.font = `700 22px ${FONT_STACK}`;
      ctx.fillText(assignees.length > 0 ? '✓' : '○', innerX + 20, y + 36);

      ctx.fillStyle = '#0F172A';
      ctx.font = `600 22px ${FONT_STACK}`;
      const labelLine = wrapLines(ctx, item.label, innerW * 0.52, 1)[0] ?? item.label;
      ctx.fillText(labelLine, innerX + 54, y + 36);

      if (assignees.length > 0) {
        ctx.fillStyle = '#15803D';
        ctx.font = `500 20px ${FONT_STACK}`;
        ctx.textAlign = 'right';
        const who = wrapLines(ctx, assignees.join(', '), innerW * 0.36, 1)[0] ?? '';
        ctx.fillText(who, innerX + innerW - 22, y + 36);
        ctx.textAlign = 'left';
      }

      y += 66;
    }

    if (bringItems.length > visibleItems.length) {
      ctx.fillStyle = '#64748B';
      ctx.font = `500 20px ${FONT_STACK}`;
      ctx.fillText(`+ ${bringItems.length - visibleItems.length} elementos más en la lista`, innerX, y + 14);
      y += 34;
    }
  }

  // Closing note
  if (closingNote && closingNote.trim()) {
    y += 12;
    ctx.fillStyle = '#334155';
    ctx.font = `500 22px ${FONT_STACK}`;
    const noteLines = wrapLines(ctx, closingNote.trim(), innerW, 2);
    for (const line of noteLines) {
      ctx.fillText(line, innerX, y);
      y += 32;
    }
  }

  // Discreet Footer
  const footerY = height - 116;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 34);
  ctx.lineTo(innerX + innerW, footerY - 34);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = `500 20px ${FONT_STACK}`;
  ctx.fillText(`${members.length} integrantes · ${getSiteHost()}`, innerX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 18px ${FONT_STACK}`;
  ctx.fillText('junte · Creado por Sho Nakamura', innerX + innerW, footerY);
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
