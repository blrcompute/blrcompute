/**
 * Exact absolute stability regions S_p = { z in C : |R_p(z)| <= 1 }
 * for explicit Runge-Kutta methods of order p = 1, 2, 4,
 * where R_p(z) = sum_{k=0}^p z^k / k!.
 *
 * Contours are extracted at build time via Marching Squares on a fine grid
 * with strictly isotropic scaling so circles remain circular.
 */

interface Complex {
  re: number;
  im: number;
}

function stabilityMagnitude(re: number, im: number, order: 1 | 2 | 4): number {
  let sumRe = 1;
  let sumIm = 0;
  let termRe = 1;
  let termIm = 0;

  for (let k = 1; k <= order; k += 1) {
    const nextRe = (termRe * re - termIm * im) / k;
    const nextIm = (termRe * im + termIm * re) / k;
    termRe = nextRe;
    termIm = nextIm;
    sumRe += termRe;
    sumIm += termIm;
  }

  return Math.hypot(sumRe, sumIm);
}

function extractLevelSet(
  grid: number[][],
  level: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  toSvgX: (x: number) => number,
  toSvgY: (y: number) => number
): string {
  const ny = grid.length - 1;
  const nx = grid[0].length - 1;
  const dx = (xMax - xMin) / nx;
  const dy = (yMax - yMin) / ny;
  const segments: string[] = [];

  const interp = (a: number, b: number): number => {
    const denom = b - a;
    if (Math.abs(denom) < 1e-12) return 0.5;
    return (level - a) / denom;
  };

  const push = (p1: Complex, p2: Complex) => {
    segments.push(
      `M${toSvgX(p1.re).toFixed(2)},${toSvgY(p1.im).toFixed(2)}L${toSvgX(p2.re).toFixed(2)},${toSvgY(p2.im).toFixed(2)}`
    );
  };

  for (let j = 0; j < ny; j += 1) {
    const y0 = yMin + j * dy;
    const y1 = y0 + dy;
    for (let i = 0; i < nx; i += 1) {
      const x0 = xMin + i * dx;
      const x1 = x0 + dx;

      const v0 = grid[j][i];
      const v1 = grid[j][i + 1];
      const v2 = grid[j + 1][i + 1];
      const v3 = grid[j + 1][i];

      const idx =
        (v0 <= level ? 8 : 0) |
        (v1 <= level ? 4 : 0) |
        (v2 <= level ? 2 : 0) |
        (v3 <= level ? 1 : 0);

      if (idx === 0 || idx === 15) continue;

      const bottom: Complex = { re: x0 + interp(v0, v1) * dx, im: y0 };
      const right: Complex = { re: x1, im: y0 + interp(v1, v2) * dy };
      const top: Complex = { re: x0 + interp(v3, v2) * dx, im: y1 };
      const left: Complex = { re: x0, im: y0 + interp(v0, v3) * dy };

      switch (idx) {
        case 1:
        case 14:
          push(left, top);
          break;
        case 2:
        case 13:
          push(top, right);
          break;
        case 3:
        case 12:
          push(left, right);
          break;
        case 4:
        case 11:
          push(bottom, right);
          break;
        case 5:
          push(bottom, left);
          push(top, right);
          break;
        case 6:
        case 9:
          push(bottom, top);
          break;
        case 7:
        case 8:
          push(bottom, left);
          break;
        case 10:
          push(bottom, right);
          push(left, top);
          break;
      }
    }
  }

  return segments.join('');
}

function buildRk4Region(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  nx: number,
  ny: number,
  toSvgX: (x: number) => number,
  toSvgY: (y: number) => number
): { strokePath: string; fillPath: string } {
  const grid: number[][] = [];
  for (let j = 0; j <= ny; j += 1) {
    const y = yMin + ((yMax - yMin) * j) / ny;
    const row: number[] = [];
    for (let i = 0; i <= nx; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / nx;
      row.push(stabilityMagnitude(x, y, 4));
    }
    grid.push(row);
  }

  const strokePath = extractLevelSet(grid, 1.0, xMin, xMax, yMin, yMax, toSvgX, toSvgY);

  // Exact horizontal scanline fill so even concave pockets near (-1.6, ±1.8) stay exact
  const dx = (xMax - xMin) / nx;
  const fillPathParts: string[] = [];
  for (let j = 0; j < ny; j += 1) {
    const yMid = yMin + ((yMax - yMin) * (j + 0.5)) / ny;
    let inSeg = false;
    let xStart = 0;
    for (let i = 0; i <= nx; i += 1) {
      const x = xMin + i * dx;
      const inside = i < nx && stabilityMagnitude(x + 0.5 * dx, yMid, 4) <= 1.0;
      if (inside && !inSeg) {
        inSeg = true;
        xStart = toSvgX(x);
      } else if (!inside && inSeg) {
        inSeg = false;
        const xEnd = toSvgX(x);
        const yTop = toSvgY(yMin + ((yMax - yMin) * (j + 1)) / ny);
        const yBot = toSvgY(yMin + ((yMax - yMin) * j) / ny);
        fillPathParts.push(
          `M${xStart.toFixed(1)},${yTop.toFixed(1)}H${xEnd.toFixed(1)}V${yBot.toFixed(1)}H${xStart.toFixed(1)}Z`
        );
      }
    }
  }

  return { strokePath, fillPath: fillPathParts.join('') };
}

export interface StabilityFigureData {
  width: number;
  height: number;
  plot: { left: number; right: number; top: number; bottom: number };
  axisX: number;
  axisY: number;
  xTicks: Array<{ label: string; x: number }>;
  yTicks: Array<{ label: string; y: number }>;
  rk1Path: string;
  rk2Path: string;
  rk4Path: string;
  rk4Fill: string;
  rk1Fill: string;
  labels: Array<{ text: string; x: number; y: number; color: string }>;
}

export function generateStabilityFigure(): StabilityFigureData {
  // Isotropic scale covering full RK4 domain: Re in [-2.785, 0], Im in [-2.828, +2.828]
  const xMin = -3.35;
  const xMax = 0.85;
  const yMin = -3.2;
  const yMax = 3.2;
  const scale = 39; // px per unit

  const plotW = Math.round((xMax - xMin) * scale); // 164
  const plotH = Math.round((yMax - yMin) * scale); // 250

  const plotLeft = 112;
  const plotTop = 18;
  const plot = {
    left: plotLeft,
    right: plotLeft + plotW,
    top: plotTop,
    bottom: plotTop + plotH,
  };
  const width = 360;
  const height = plot.bottom + 36;

  const toSvgX = (re: number) => plot.left + (re - xMin) * scale;
  const toSvgY = (im: number) => plot.bottom - (im - yMin) * scale;

  // RK1 is an exact unit circle centered at (-1, 0)
  const rk1Pts: string[] = [];
  for (let k = 0; k <= 120; k += 1) {
    const theta = (2 * Math.PI * k) / 120;
    const re = -1 + Math.cos(theta);
    const im = Math.sin(theta);
    rk1Pts.push(`${k === 0 ? 'M' : 'L'}${toSvgX(re).toFixed(2)},${toSvgY(im).toFixed(2)}`);
  }
  const rk1Path = `${rk1Pts.join('')}Z`;

  const rk2Grid: number[][] = [];
  const nx = 160;
  const ny = 180;
  for (let j = 0; j <= ny; j += 1) {
    const y = yMin + ((yMax - yMin) * j) / ny;
    const row: number[] = [];
    for (let i = 0; i <= nx; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / nx;
      row.push(stabilityMagnitude(x, y, 2));
    }
    rk2Grid.push(row);
  }
  const rk2Path = extractLevelSet(rk2Grid, 1.0, xMin, xMax, yMin, yMax, toSvgX, toSvgY);

  const rk4 = buildRk4Region(xMin, xMax, yMin, yMax, 180, 220, toSvgX, toSvgY);

  const xTicks = [-3, -2, -1, 0].map((v) => ({ label: String(v), x: toSvgX(v) }));
  const yTicks = [-2, -1, 1, 2].map((v) => ({
    label: `${v > 0 ? '+' : '−'}${Math.abs(v) === 1 ? '' : Math.abs(v)}i`,
    y: toSvgY(v),
  }));

  return {
    width,
    height,
    plot,
    axisX: toSvgX(0),
    axisY: toSvgY(0),
    xTicks,
    yTicks,
    rk1Path,
    rk1Fill: rk1Path,
    rk2Path,
    rk4Path: rk4.strokePath,
    rk4Fill: rk4.fillPath,
    labels: [
      { text: 'RK1', x: toSvgX(-1.0), y: toSvgY(0.32), color: '#6E6C66' },
      { text: 'RK2', x: toSvgX(-1.12), y: toSvgY(1.36), color: '#4B4A46' },
      { text: 'RK4', x: toSvgX(-1.82), y: toSvgY(2.26), color: '#1E3A5F' },
    ],
  };
}
