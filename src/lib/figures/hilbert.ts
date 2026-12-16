import type { MathematicalFigure, SvgLineSpec } from './types';

/**
 * Computes (x, y) coordinates on an order-k Hilbert space-filling curve
 * for index d in [0, 4^k - 1] via iterative quadrant rotation/reflection.
 */
function hilbertIndexToPoint(order: number, index: number): { x: number; y: number } {
  const n = 1 << order;
  let x = 0;
  let y = 0;
  let t = index;

  for (let s = 1; s < n; s <<= 1) {
    const rx = (t >> 1) & 1;
    const ry = (t ^ rx) & 1;

    // Rotate/flip quadrant
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      const tmp = x;
      x = y;
      y = tmp;
    }

    x += s * rx;
    y += s * ry;
    t >>= 2;
  }

  return { x, y };
}

function buildHilbertPath(
  order: number,
  originX: number,
  originY: number,
  size: number
): { d: string; start: { x: number; y: number }; end: { x: number; y: number } } {
  const n = 1 << order;
  const total = n * n;
  const cell = size / n;

  const segments: string[] = [];
  let start = { x: 0, y: 0 };
  let end = { x: 0, y: 0 };

  for (let i = 0; i < total; i += 1) {
    const pt = hilbertIndexToPoint(order, i);
    const px = originX + (pt.x + 0.5) * cell;
    // Flip y so curve begins bottom-left and ends bottom-right (classic Hilbert orientation)
    const py = originY + (n - 1 - pt.y + 0.5) * cell;
    if (i === 0) start = { x: px, y: py };
    if (i === total - 1) end = { x: px, y: py };
    segments.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`);
  }

  return { d: segments.join(' '), start, end };
}

/**
 * Generates a fourth-order Hilbert space-filling curve H_4 (256 vertices),
 * with a whisper-faint second-order skeleton H_2 and quadrant hairlines
 * illustrating recursive spatial locality.
 */
export function generateHilbertFigure(): MathematicalFigure {
  const viewBoxWidth = 200;
  const viewBoxHeight = 200;
  const pad = 2.5;
  const size = viewBoxWidth - pad * 2;
  const mid = pad + size / 2;

  const h2 = buildHilbertPath(2, pad, pad, size);
  const h4 = buildHilbertPath(4, pad, pad, size);

  const quadrantLines: SvgLineSpec[] = [
    {
      x1: mid,
      y1: pad,
      x2: mid,
      y2: pad + size,
      stroke: '#DDD8CB',
      strokeWidth: 0.6,
      strokeDasharray: '2,3',
    },
    {
      x1: pad,
      y1: mid,
      x2: pad + size,
      y2: mid,
      stroke: '#DDD8CB',
      strokeWidth: 0.6,
      strokeDasharray: '2,3',
    },
  ];

  return {
    id: 'hilbert-h4',
    title: 'Fourth-order Hilbert space-filling curve',
    description:
      'A continuous space-filling Hilbert curve of order four traversing 256 lattice points in the unit square, illustrating recursive spatial locality.',
    caption: 'Hilbert curve H₄ · n = 256',
    viewBoxWidth,
    viewBoxHeight,
    rects: [
      {
        x: pad,
        y: pad,
        width: size,
        height: size,
        fill: 'none',
        stroke: '#DCD7CA',
        strokeWidth: 0.75,
      },
    ],
    lines: quadrantLines,
    paths: [
      {
        d: h2.d,
        stroke: '#C4BEB0',
        strokeWidth: 0.7,
        opacity: 0.55,
        strokeLinecap: 'square',
        strokeLinejoin: 'miter',
      },
      {
        d: h4.d,
        stroke: '#244E45',
        strokeWidth: 1.05,
        opacity: 0.9,
        strokeLinecap: 'square',
        strokeLinejoin: 'miter',
      },
    ],
    circles: [
      {
        cx: h4.start.x,
        cy: h4.start.y,
        r: 2.1,
        fill: '#F8F6EF',
        stroke: '#24241F',
        strokeWidth: 1,
      },
      {
        cx: h4.end.x,
        cy: h4.end.y,
        r: 2.1,
        fill: '#24241F',
      },
    ],
  };
}
