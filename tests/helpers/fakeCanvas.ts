/**
 * Lienzo falso para pruebas: registra cada texto y cada línea que la tarjeta
 * dibuja, con medidas aproximadas pero deterministas. Permite comprobar
 * posiciones reales (no solo el alto total) sin un navegador.
 */

export interface TextOp {
  text: string;
  x: number;
  y: number;
  font: string;
  align: string;
}

export interface LineOp {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FakeCanvas {
  width: number;
  height: number;
  ops: {
    texts: TextOp[];
    lines: LineOp[];
    fills: Array<{ x: number; y: number; w: number; h: number }>;
  };
  getContext: (kind: '2d') => unknown;
}

function fontSize(font: string): number {
  const match = font.match(/(\d+(?:\.\d+)?)px/);
  return match ? Number(match[1]) : 16;
}

/** Ancho aproximado y estable: suficiente para plegar texto como lo haría el navegador. */
export function estimateWidth(text: string, font: string): number {
  return text.length * fontSize(font) * 0.53;
}

export function createFakeCanvas(): FakeCanvas {
  const ops: FakeCanvas['ops'] = { texts: [], lines: [], fills: [] };
  const canvas: FakeCanvas = {
    width: 0,
    height: 0,
    ops,
    getContext: () => ctx,
  };

  const ctx = {
    font: '16px sans-serif',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    textAlign: 'left',
    measureText(text: string) {
      return { width: estimateWidth(text, ctx.font) };
    },
    fillRect(x: number, y: number, w: number, h: number) {
      ops.fills.push({ x, y, w, h });
    },
    fillText(text: string, x: number, y: number) {
      ops.texts.push({ text, x, y, font: ctx.font, align: ctx.textAlign });
    },
    beginPath() {},
    moveTo(x: number, y: number) {
      (ctx as unknown as { _pen: { x: number; y: number } })._pen = { x, y };
    },
    lineTo(x: number, y: number) {
      const pen = (ctx as unknown as { _pen?: { x: number; y: number } })._pen ?? { x, y };
      ops.lines.push({ x1: pen.x, y1: pen.y, x2: x, y2: y });
      (ctx as unknown as { _pen: { x: number; y: number } })._pen = { x, y };
    },
    arcTo() {},
    closePath() {},
    fill() {},
    stroke() {},
  };

  return canvas;
}

export function installFakeDocument(): { restore: () => void; canvases: FakeCanvas[] } {
  const canvases: FakeCanvas[] = [];
  const fakeDocument = {
    fonts: { ready: Promise.resolve() },
    createElement: () => {
      const canvas = createFakeCanvas();
      canvases.push(canvas);
      return canvas;
    },
  };
  const previous = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = fakeDocument;
  return {
    restore: () => {
      (globalThis as { document?: unknown }).document = previous;
    },
    canvases,
  };
}
