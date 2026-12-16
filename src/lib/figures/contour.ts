import type { MathematicalFigure, SvgPathSpec } from './types';

/**
 * Smooth analytical scalar field combining harmonic standing waves and
 * two asymmetric Gaussian wells, resembling a potential energy landscape.
 */
function scalarField(x: number, y: number): number {
  const g1 = 1.15 * Math.exp(-((x + 0.55) ** 2 + (y - 0.35) ** 2) / 0.42);
  const g2 = -0.95 * Math.exp(-((x - 0.62) ** 2 + (y + 0.42) ** 2) / 0.48);
  const g3 = 0.55 * Math.exp(-((x - 0.35) ** 2 + (y - 0.65) ** 2) / 0.32);
  const wave = 0.18 * Math.sin(2.4 * x) * Math.cos(2.1 * y);
  return g1 + g2 + g3 + wave;
}

/**
 * Extracts iso-contour segments using Marching Squares on an N x N grid
 * for a given threshold level.
 */
function extractContourPath(
  grid: number[][],
  level: number,
  pad: number,
  size: number
): string {
  const n = grid.length - 1;
  const step = size / n;
  const segments: string[] = [];

  const interp = (v1: number, v2: number): number => {
    const denom = v2 - v1;
    if (Math.abs(denom) < 1e-9) return 0.5;
    return (level - v1) / denom;
  };

  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const v0 = grid[j][i]; // top-left
      const v1 = grid[j][i + 1]; // top-right
      const v2 = grid[j + 1][i + 1]; // bottom-right
      const v3 = grid[j + 1][i]; // bottom-left

      const idx =
        (v0 >= level ? 8 : 0) |
        (v1 >= level ? 4 : 0) |
        (v2 >= level ? 2 : 0) |
        (v3 >= level ? 1 : 0);

      if (idx === 0 || idx === 15) continue;

      const x0 = pad + i * step;
      const y0 = pad + j * step;

      // Edge midpoints: top(0), right(1), bottom(2), left(3)
      const top = { x: x0 + interp(v0, v1) * step, y: y0 };
      const right = { x: x0 + step, y: y0 + interp(v1, v2) * step };
      const bottom = { x: x0 + interp(v3, v2) * step, y: y0 + step };
      const left = { x: x0, y: y0 + interp(v0, v3) * step };

      const pushSeg = (a: { x: number; y: number }, b: { x: number; y: number }) => {
        segments.push(`M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`);
      };

      switch (idx) {
        case 1:
        case 14:
          pushSeg(left, bottom);
          break;
        case 2:
        case 13:
          pushSeg(bottom, right);
          break;
        case 3:
        case 12:
          pushSeg(left, right);
          break;
        case 4:
        case 11:
          pushSeg(top, right);
          break;
        case 5:
          pushSeg(top, left);
          pushSeg(bottom, right);
          break;
        case 6:
        case 9:
          pushSeg(top, bottom);
          break;
        case 7:
        case 8:
          pushSeg(top, left);
          break;
        case 10:
          pushSeg(top, right);
          pushSeg(left, bottom);
          break;
      }
    }
  }

  return segments.join(' ');
}

export function generateContourFigure(): MathematicalFigure {
  const viewBoxWidth = 200;
  const viewBoxHeight = 200;
  const pad = 10;
  const size = viewBoxWidth - pad * 2;
  const resolution = 52;

  const grid: number[][] = [];
  for (let j = 0; j <= resolution; j += 1) {
    const row: number[] = [];
    const y = -1.5 + (3.0 * j) / resolution;
    for (let i = 0; i <= resolution; i += 1) {
      const x = -1.5 + (3.0 * i) / resolution;
      row.push(scalarField(x, y));
    }
    grid.push(row);
  }

  const levels = [-0.85, -0.65, -0.45, -0.25, -0.05, 0.15, 0.35, 0.55, 0.75, 0.95];
  const paths: SvgPathSpec[] = [];

  for (let k = 0; k < levels.length; k += 1) {
    const level = levels[k];
    const d = extractContourPath(grid, level, pad, size);
    if (!d) continue;
    const isMajor = k % 2 === 1;
    paths.push({
      d,
      stroke: isMajor ? '#244E45' : '#8A867A',
      strokeWidth: isMajor ? 0.95 : 0.6,
      opacity: isMajor ? 0.88 : 0.55,
      strokeLinecap: 'round',
    });
  }

  return {
    id: 'contour-field',
    title: 'Scalar potential iso-contour field',
    description:
      'Iso-contour lines extracted via marching squares from a smooth two-dimensional potential field.',
    caption: 'Fig. 1 · Level sets of φ(x, y)',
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
    paths,
  };
}
