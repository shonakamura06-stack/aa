import type { JunteMoment } from '../types';

/**
 * La tarjeta PNG es una pieza para compartir, no la fuente de verdad: entra un
 * puñado de momentos y el resto se resume con «y N más». El detalle completo
 * sigue en el junte, el resumen de WhatsApp y el calendario.
 */
export const MAX_CARD_MOMENTS = 3;

export const MOMENT_LINE_HEIGHT = 26;
export const MOMENT_EXTRA_LINE_HEIGHT = 28;
export const MOMENT_NOTE_HEIGHT = 26;
export const MOMENT_ROW_GAP = 12;
export const MOMENT_SECTION_HEADER = 24;
/** Aire entre el último momento (o su aviso «y N más») y la sección siguiente. */
export const MOMENT_SECTION_GAP = 20;

export type MomentFont = 'time' | 'title' | 'note';

export interface CardMomentRow {
  time: string;
  titleLines: string[];
  noteLine: string | null;
  /** Ancho reservado para la hora; el título empieza después. */
  timeWidth: number;
}

export interface CardMomentsLayout {
  rows: CardMomentRow[];
  hiddenCount: number;
  moreLabel: string | null;
}

export interface LayoutCardMomentsOptions {
  maxWidth: number;
  measure: (text: string, font: MomentFont) => number;
  maxMoments?: number;
  timeGap?: number;
  maxTitleLines?: number;
}

function normalize(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Hora corta y estable: «21:30:00» → «21:30». */
export function cardMomentTime(value: string): string {
  const match = normalize(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return normalize(value).slice(0, 8);
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/**
 * Corte por palabras con elipsis. Nunca devuelve más líneas de las pedidas y
 * nunca deja una línea que se salga del ancho disponible.
 */
export function wrapCardText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (text: string) => number,
): string[] {
  const words = normalize(text).split(' ').filter(Boolean);
  if (words.length === 0 || maxLines < 1) return [];

  const lines: string[] = [];
  let current = '';
  let index = 0;

  while (index < words.length && lines.length < maxLines) {
    const candidate = current ? `${current} ${words[index]}` : words[index];
    if (measure(candidate) <= maxWidth) {
      current = candidate;
      index += 1;
      continue;
    }

    if (current) {
      lines.push(current);
      current = '';
      continue;
    }

    // Una sola palabra más ancha que el espacio: se corta con elipsis.
    lines.push(ellipsize(words[index], maxWidth, measure));
    index += 1;
  }

  if (current && lines.length < maxLines) lines.push(current);

  if (index < words.length) {
    const last = lines.length > 0 ? lines.length - 1 : 0;
    const base = lines[last] ?? '';
    if (!base.endsWith('…')) {
      lines[last] = ellipsize(base ? `${base} ${words[index]}` : words[index], maxWidth, measure);
    }
  }

  return lines;
}

function ellipsize(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
): string {
  const clean = normalize(text);
  if (measure(clean) <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && measure(`${cut}…`) > maxWidth) {
    cut = cut.slice(0, -1).trimEnd();
  }
  return cut.length > 1 ? `${cut}…` : '…';
}

export function layoutCardMoments(
  moments: JunteMoment[],
  options: LayoutCardMomentsOptions,
): CardMomentsLayout {
  const {
    maxWidth,
    measure,
    maxMoments = MAX_CARD_MOMENTS,
    timeGap = 18,
    maxTitleLines = 2,
  } = options;

  const sorted = [...(moments ?? [])].sort((a, b) =>
    cardMomentTime(a.at_time).localeCompare(cardMomentTime(b.at_time)),
  );
  const visible = sorted.slice(0, Math.max(0, maxMoments));
  const hiddenCount = Math.max(0, sorted.length - visible.length);

  const rows: CardMomentRow[] = visible.map((moment) => {
    const time = cardMomentTime(moment.at_time);
    const timeWidth = Math.ceil(measure(time, 'time'));
    const textWidth = Math.max(40, maxWidth - timeWidth - timeGap);
    const titleLines = wrapCardText(moment.title, textWidth, maxTitleLines, (text) =>
      measure(text, 'title'),
    );
    const note = normalize(moment.note);
    const noteLine = note ? wrapCardText(note, textWidth, 1, (text) => measure(text, 'note'))[0] ?? null : null;
    return { time, titleLines, noteLine, timeWidth };
  });

  return {
    rows,
    hiddenCount,
    moreLabel: hiddenCount > 0 ? `y ${hiddenCount} más en el junte` : null,
  };
}

/**
 * Alto exacto que ocupa el bloque al dibujarse: encabezado, filas, la línea
 * «y N más» y el aire final. Se usa para el modelo de cursor de la tarjeta.
 */
export function cardMomentsHeight(layout: CardMomentsLayout): number {
  // Con cero filas pero momentos ocultos queda solo el encabezado y la línea.
  if (layout.rows.length === 0) {
    return layout.moreLabel
      ? MOMENT_SECTION_HEADER + MOMENT_LINE_HEIGHT + MOMENT_SECTION_GAP
      : 0;
  }
  let height = MOMENT_SECTION_HEADER;
  for (const row of layout.rows) {
    height += MOMENT_LINE_HEIGHT;
    height += Math.max(0, row.titleLines.length - 1) * MOMENT_EXTRA_LINE_HEIGHT;
    if (row.noteLine) height += MOMENT_NOTE_HEIGHT;
    height += MOMENT_ROW_GAP;
  }
  if (layout.moreLabel) height += MOMENT_LINE_HEIGHT;
  return height + MOMENT_SECTION_GAP;
}
