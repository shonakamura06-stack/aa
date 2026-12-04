import { formatFullDateEs, formatMonthYearEs, getMonthGrid, parseISODate } from './calendar';
import type { Junte, JunteBringItem } from '../types';

export interface InviteCardOptions {
  junte: Junte;
  ownerName: string;
  memberNames: string[];
  bringItems: JunteBringItem[];
  closingMessage?: string;
  shareDomain?: string;
}

const CARD_W = 1080;
const CARD_H = 1350;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          const last = lines[maxLines - 1];
          lines[maxLines - 1] = truncateText(ctx, last + ' ' + word, maxWidth);
          return lines;
        }
      }
      if (ctx.measureText(word).width > maxWidth) {
        current = truncateText(ctx, word, maxWidth);
      } else {
        current = word;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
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
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPaperTexture(ctx: CanvasRenderingContext2D) {
  // Base warm cotton paper
  ctx.fillStyle = '#F5F1E8';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle deterministic paper grain (tactile print feel, zero AI gradients)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rand() * CARD_W);
    const y = Math.floor(rand() * CARD_H);
    const dark = rand() > 0.5;
    ctx.fillStyle = dark ? 'rgba(27, 25, 23, 0.022)' : 'rgba(255, 255, 255, 0.035)';
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawBrandMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 28;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = '#1B1917';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 2, 4, 24, 22, 3);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(2, 10.5);
  ctx.lineTo(26, 10.5);
  ctx.moveTo(9, 1.8);
  ctx.lineTo(9, 6.2);
  ctx.moveTo(19, 1.8);
  ctx.lineTo(19, 6.2);
  ctx.stroke();

  ctx.fillStyle = '#213629';
  drawRoundedRect(ctx, 6.5, 14, 6, 6, 1);
  ctx.fill();

  ctx.fillStyle = '#C7983E';
  drawRoundedRect(ctx, 15.5, 14, 6, 6, 1);
  ctx.fill();
  ctx.restore();
}

export async function renderConfirmedInviteCard(options: InviteCardOptions): Promise<Blob> {
  const { junte, ownerName, memberNames, bringItems, closingMessage, shareDomain } = options;
  if (!junte.confirmed_date) {
    throw new Error('Primero fija una fecha confirmada para generar la invitación.');
  }

  // Ensure web fonts (Fraunces, Instrument Sans, IBM Plex Mono) are loaded before painting
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Fall back to system serif/sans gracefully
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo para la invitación.');

  const serif = "'Fraunces', Georgia, serif";
  const sans = "'Instrument Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  const mono = "'IBM Plex Mono', ui-monospace, monospace";

  // 1. Paper surface + double editorial print frame
  drawPaperTexture(ctx);

  ctx.strokeStyle = '#1B1917';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, CARD_W - 80, CARD_H - 80);

  ctx.strokeStyle = '#D5CDBE';
  ctx.lineWidth = 1;
  ctx.strokeRect(50, 50, CARD_W - 100, CARD_H - 100);

  // 2. Top print header
  const padX = 84;
  const rightX = CARD_W - padX;

  drawBrandMark(ctx, padX, 76, 30);

  ctx.fillStyle = '#1B1917';
  ctx.font = `600 22px ${serif}`;
  ctx.fillText('Junte', padX + 40, 99);

  ctx.fillStyle = '#736B61';
  ctx.font = `500 14px ${mono}`;
  ctx.fillText('·   FECHA CONFIRMADA', padX + 114, 98);

  const confirmedParsed = parseISODate(junte.confirmed_date);
  const monthHeader = formatMonthYearEs(
    confirmedParsed.getFullYear(),
    confirmedParsed.getMonth(),
  ).toUpperCase();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9E7322';
  ctx.font = `500 14px ${mono}`;
  ctx.fillText(`DÍA DESIGNADO  ·  ${monthHeader}`, rightX, 98);
  ctx.textAlign = 'left';

  ctx.strokeStyle = '#1B1917';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 126);
  ctx.lineTo(rightX, 126);
  ctx.stroke();

  // 3. Main 2-column asymmetric spread (Left: title + date + details | Right: Month calendar with GOLD day)
  const leftW = 505;
  const calX = 626;
  const calW = rightX - calX; // 370px
  const topBlockY = 166;

  // Left Column
  ctx.fillStyle = '#736B61';
  ctx.font = `500 14px ${mono}`;
  ctx.fillText(`ORGANIZA ${ownerName.toUpperCase()}`, padX, topBlockY);

  // Title (auto-scale cleanly for longer titles)
  const titleSize = junte.title.length > 34 ? 44 : 52;
  ctx.fillStyle = '#1B1917';
  ctx.font = `600 ${titleSize}px ${serif}`;
  const titleLines = wrapLines(ctx, junte.title, leftW, 3);
  let cursorY = topBlockY + 56;
  const titleLineH = Math.round(titleSize * 1.12);
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += titleLineH;
  }

  // Confirmed Date Callout with vertical gold bar
  cursorY += 12;
  const dateCardY = cursorY;
  const timeText = (junte.confirmed_time || junte.time_hint || '').trim();
  const locationText = (junte.location_hint || '').trim();
  const formattedDate = formatFullDateEs(junte.confirmed_date);

  const metaItems: Array<{ label: string; value: string }> = [];
  if (timeText) metaItems.push({ label: 'HORA', value: timeText });
  if (locationText) metaItems.push({ label: 'LUGAR', value: locationText });

  const dateCalloutH = 74 + (metaItems.length > 0 ? metaItems.length * 36 + 10 : 0);

  // Warm tinted strip behind date
  ctx.fillStyle = '#EFE9DC';
  drawRoundedRect(ctx, padX, dateCardY, leftW, dateCalloutH, 4);
  ctx.fill();

  // Solid gold editorial accent bar on left
  ctx.fillStyle = '#C7983E';
  ctx.fillRect(padX, dateCardY, 7, dateCalloutH);

  ctx.fillStyle = '#8F671D';
  ctx.font = `500 13px ${mono}`;
  ctx.fillText('NOS JUNTAMOS EL', padX + 24, dateCardY + 26);

  ctx.fillStyle = '#1B1917';
  ctx.font = `600 29px ${serif}`;
  ctx.fillText(truncateText(ctx, formattedDate, leftW - 40), padX + 24, dateCardY + 60);

  let metaY = dateCardY + 96;
  for (const item of metaItems) {
    ctx.fillStyle = '#736B61';
    ctx.font = `500 13px ${mono}`;
    ctx.fillText(item.label, padX + 24, metaY);

    ctx.fillStyle = '#1B1917';
    ctx.font = `500 20px ${sans}`;
    ctx.fillText(truncateText(ctx, item.value, leftW - 108), padX + 94, metaY);
    metaY += 36;
  }

  cursorY = dateCardY + dateCalloutH + 26;

  // Plan description (up to 4 clean lines if space permits)
  if (junte.description.trim()) {
    const availH = 655 - cursorY;
    const maxDescLines = Math.max(2, Math.min(4, Math.floor(availH / 30)));
    ctx.fillStyle = '#4E4942';
    ctx.font = `400 20px ${sans}`;
    const descLines = wrapLines(ctx, junte.description, leftW, maxDescLines);
    for (const line of descLines) {
      ctx.fillText(line, padX, cursorY);
      cursorY += 29;
    }
  }

  // Right Column: Printed Mini-Calendar with Confirmed Day in GOLD
  const calY = topBlockY - 12;
  const cells = getMonthGrid(confirmedParsed.getFullYear(), confirmedParsed.getMonth());
  const numRows = Math.ceil(cells.length / 7);
  const calCellSize = 44;
  const calInnerPad = 24;
  const calGridW = calW - calInnerPad * 2;
  const colStep = calGridW / 7;
  const calH = 128 + numRows * calCellSize + 56;

  // Calendar card sheet
  ctx.fillStyle = '#FCFBF8';
  drawRoundedRect(ctx, calX, calY, calW, calH, 6);
  ctx.fill();
  ctx.strokeStyle = '#D5CDBE';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Crisp top charcoal accent rule on calendar sheet
  ctx.fillStyle = '#1B1917';
  ctx.fillRect(calX, calY, calW, 4);

  // Month title
  ctx.fillStyle = '#1B1917';
  ctx.font = `500 23px ${serif}`;
  ctx.fillText(
    formatMonthYearEs(confirmedParsed.getFullYear(), confirmedParsed.getMonth()),
    calX + calInnerPad,
    calY + 46,
  );

  ctx.strokeStyle = '#E5DEC9';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(calX + calInnerPad, calY + 62);
  ctx.lineTo(calX + calW - calInnerPad, calY + 62);
  ctx.stroke();

  // Weekday headers (Lun..Dom)
  const weekdays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  ctx.textAlign = 'center';
  ctx.fillStyle = '#736B61';
  ctx.font = `500 13px ${mono}`;
  for (let i = 0; i < 7; i++) {
    const cx = calX + calInnerPad + colStep * i + colStep / 2;
    ctx.fillText(weekdays[i], cx, calY + 90);
  }

  // Calendar day cells
  const gridStartY = calY + 114;
  for (let idx = 0; idx < cells.length; idx++) {
    const cell = cells[idx];
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const cx = calX + calInnerPad + colStep * col + colStep / 2;
    const cy = gridStartY + row * calCellSize + 14;

    const isConfirmed = cell.iso === junte.confirmed_date;

    if (isConfirmed) {
      // Subtle warm gold halo + solid print gold stamp + crisp inner rule
      const boxW = 40;
      const boxH = 38;
      const bx = cx - boxW / 2;
      const by = cy - 25;

      ctx.fillStyle = '#EFE3C2';
      drawRoundedRect(ctx, bx - 4, by - 4, boxW + 8, boxH + 8, 6);
      ctx.fill();

      ctx.fillStyle = '#C7983E';
      drawRoundedRect(ctx, bx, by, boxW, boxH, 4);
      ctx.fill();

      ctx.strokeStyle = '#9E7322';
      ctx.lineWidth = 1.25;
      drawRoundedRect(ctx, bx, by, boxW, boxH, 4);
      ctx.stroke();

      ctx.fillStyle = '#1B1917';
      ctx.font = `600 18px ${mono}`;
      ctx.fillText(String(cell.dayNumber), cx, cy + 1);
    } else {
      ctx.fillStyle = cell.inCurrentMonth ? '#3E3934' : '#CBC3B4';
      ctx.font = `400 16px ${mono}`;
      ctx.fillText(String(cell.dayNumber), cx, cy);
    }
  }

  // Mini-calendar footer legend
  const calFootY = calY + calH - 24;
  ctx.strokeStyle = '#E5DEC9';
  ctx.beginPath();
  ctx.moveTo(calX + calInnerPad, calFootY - 24);
  ctx.lineTo(calX + calW - calInnerPad, calFootY - 24);
  ctx.stroke();

  ctx.fillStyle = '#C7983E';
  drawRoundedRect(ctx, calX + calInnerPad, calFootY - 11, 12, 12, 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#4E4942';
  ctx.font = `500 13px ${mono}`;
  ctx.fillText('DÍA ACORDADO', calX + calInnerPad + 20, calFootY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#736B61';
  ctx.fillText(
    `${memberNames.length} ${memberNames.length === 1 ? 'PERSONA' : 'PERSONAS'}`,
    calX + calW - calInnerPad,
    calFootY,
  );
  ctx.textAlign = 'left';

  // 4. Divider before "Qué llevar"
  const sectionY = Math.max(664, calY + calH + 34, cursorY + 24);
  ctx.strokeStyle = '#D5CDBE';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(padX, sectionY);
  ctx.lineTo(rightX, sectionY);
  ctx.stroke();

  // 5. "QUÉ LLEVAR" Editorial Checklist Section
  const bringHeaderY = sectionY + 42;
  ctx.fillStyle = '#213629';
  ctx.font = `500 15px ${mono}`;
  ctx.fillText('QUÉ LLEVAR', padX, bringHeaderY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#736B61';
  ctx.font = `400 15px ${sans}`;
  ctx.fillText(
    bringItems.length > 0
      ? `Recomendado por ${ownerName}`
      : `Organizado por ${ownerName}`,
    rightX,
    bringHeaderY,
  );
  ctx.textAlign = 'left';

  const footerTopY = 1166;
  const listStartY = bringHeaderY + 26;
  const listAvailH = footerTopY - listStartY - 22;

  if (bringItems.length > 0) {
    // Editorial sheet box for checklist
    ctx.fillStyle = '#FCFBF8';
    drawRoundedRect(ctx, padX, listStartY, rightX - padX, listAvailH, 6);
    ctx.fill();
    ctx.strokeStyle = '#DDD5C7';
    ctx.lineWidth = 1;
    ctx.stroke();

    const innerPad = 30;
    const useTwoCols = bringItems.length > 5;
    const maxVisible = useTwoCols ? 12 : 5;
    const hasOverflow = bringItems.length > maxVisible;
    const visibleItems = hasOverflow ? bringItems.slice(0, maxVisible - 1) : bringItems.slice(0, maxVisible);

    const totalW = rightX - padX - innerPad * 2;
    const colGap = 44;
    const colW = useTwoCols ? (totalW - colGap) / 2 : totalW;
    const itemsPerCol = useTwoCols ? Math.ceil((visibleItems.length + (hasOverflow ? 1 : 0)) / 2) : visibleItems.length;
    const rowStep = Math.min(useTwoCols ? 60 : 66, Math.floor((listAvailH - 36) / Math.max(1, itemsPerCol)));

    if (useTwoCols) {
      // Subtle vertical center rule between columns
      const midX = padX + innerPad + colW + colGap / 2;
      ctx.strokeStyle = '#EAE3D6';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(midX, listStartY + 24);
      ctx.lineTo(midX, listStartY + listAvailH - 24);
      ctx.stroke();
    }

    visibleItems.forEach((item, index) => {
      const col = useTwoCols ? Math.floor(index / itemsPerCol) : 0;
      const row = useTwoCols ? index % itemsPerCol : index;
      const ix = padX + innerPad + col * (colW + colGap);
      const iy = listStartY + 34 + row * rowStep;

      // Crisp printed checkbox square
      const boxS = useTwoCols ? 18 : 20;
      ctx.strokeStyle = '#213629';
      ctx.lineWidth = 1.75;
      drawRoundedRect(ctx, ix, iy - boxS + 3, boxS, boxS, 2.5);
      ctx.stroke();

      // Label + optional note
      const textX = ix + boxS + 14;
      const textMaxW = colW - boxS - 18;
      ctx.fillStyle = '#1B1917';
      ctx.font = `600 ${useTwoCols ? 20 : 23}px ${sans}`;
      ctx.fillText(truncateText(ctx, item.label, textMaxW), textX, iy + 2);

      if (item.note.trim()) {
        ctx.fillStyle = '#686158';
        ctx.font = `400 ${useTwoCols ? 15 : 17}px ${sans}`;
        ctx.fillText(truncateText(ctx, item.note.trim(), textMaxW), textX, iy + (useTwoCols ? 22 : 25));
      }
    });

    if (hasOverflow) {
      const overflowCount = bringItems.length - visibleItems.length;
      const idx = visibleItems.length;
      const col = useTwoCols ? Math.floor(idx / itemsPerCol) : 0;
      const row = useTwoCols ? idx % itemsPerCol : idx;
      const ix = padX + innerPad + col * (colW + colGap);
      const iy = listStartY + 34 + row * rowStep;
      ctx.fillStyle = '#8F671D';
      ctx.font = `500 16px ${mono}`;
      ctx.fillText(`+ ${overflowCount} más en el checklist del enlace`, ix, iy + 2);
    }
  } else {
    // Balanced editorial block when no bring items are listed
    ctx.fillStyle = '#FCFBF8';
    drawRoundedRect(ctx, padX, listStartY, rightX - padX, listAvailH, 6);
    ctx.fill();
    ctx.strokeStyle = '#DDD5C7';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#4E4942';
    ctx.font = `400 22px ${sans}`;
    ctx.fillText(
      'Solo trae ganas de pasarla bien — no se requiere lista previa.',
      padX + 32,
      listStartY + 58,
    );

    if (memberNames.length > 0) {
      ctx.fillStyle = '#736B61';
      ctx.font = `500 13px ${mono}`;
      ctx.fillText('GRUPO CONVOCADO', padX + 32, listStartY + 114);

      ctx.fillStyle = '#1B1917';
      ctx.font = `500 20px ${sans}`;
      const namesLines = wrapLines(ctx, memberNames.join('  ·  '), rightX - padX - 64, 4);
      let ny = listStartY + 148;
      for (const line of namesLines) {
        ctx.fillText(line, padX + 32, ny);
        ny += 30;
      }
    }
  }

  // 6. Editorial Closing Footer ("Los esperamos a todos.")
  ctx.strokeStyle = '#1B1917';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerTopY);
  ctx.lineTo(rightX, footerTopY);
  ctx.stroke();

  const closing = (closingMessage || 'Los esperamos a todos.').trim();
  ctx.fillStyle = '#1B1917';
  ctx.font = `500 34px ${serif}`;
  ctx.fillText(truncateText(ctx, closing, 600), padX, footerTopY + 52);

  ctx.fillStyle = '#686158';
  ctx.font = `400 16px ${sans}`;
  ctx.fillText(
    'Marca en el enlace lo que llevas para coordinarnos mejor.',
    padX,
    footerTopY + 84,
  );

  const cleanDomain = (shareDomain || 'junte-agenda.vercel.app').replace(/^https?:\/\//, '');
  ctx.textAlign = 'right';
  ctx.fillStyle = '#736B61';
  ctx.font = `500 14px ${mono}`;
  ctx.fillText(cleanDomain, rightX, footerTopY + 82);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo exportar la imagen de invitación.'));
      },
      'image/png',
      1,
    );
  });
}
