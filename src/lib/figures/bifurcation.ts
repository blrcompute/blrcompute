import type { MathematicalFigure, SvgLineSpec, SvgPathSpec } from './types';

/**
 * Logistic map bifurcation diagram:
 *   x_{n+1} = r * x_n * (1 - x_n),  r in [2.85, 4.0]
 *
 * Uses deterministic raster-binned vertical micro-ticks to keep the SVG
 * crisp, archival, and lightweight.
 */
export function generateBifurcationFigure(): MathematicalFigure {
  const viewBoxWidth = 220;
  const viewBoxHeight = 176;
  const padX = 10;
  const padY = 10;
  const plotW = viewBoxWidth - padX * 2;
  const plotH = viewBoxHeight - padY * 2;

  const rMin = 2.88;
  const rMax = 3.995;
  const cols = 190;
  const yBins = 130;

  const denseSegments: string[] = [];
  const fineSegments: string[] = [];

  for (let c = 0; c < cols; c += 1) {
    const r = rMin + ((rMax - rMin) * c) / (cols - 1);
    let x = 0.5;

    // Discard transient
    for (let i = 0; i < 240; i += 1) {
      x = r * x * (1 - x);
    }

    const counts = new Uint8Array(yBins);
    const samples = 110;
    for (let i = 0; i < samples; i += 1) {
      x = r * x * (1 - x);
      const bin = Math.min(yBins - 1, Math.max(0, Math.floor(x * yBins)));
      counts[bin] += 1;
    }

    const px = padX + (c / (cols - 1)) * plotW;

    for (let b = 0; b < yBins; b += 1) {
      const count = counts[b];
      if (count === 0) continue;
      const py = padY + (1 - (b + 0.5) / yBins) * plotH;
      const seg = `M${px.toFixed(1)},${(py - 0.45).toFixed(1)}v0.9`;
      if (count >= 4) {
        denseSegments.push(seg);
      } else {
        fineSegments.push(seg);
      }
    }
  }

  // Subtle vertical guide at the Feigenbaum accumulation point r_inf ≈ 3.56995
  const rFeig = 3.56995;
  const feigX = padX + ((rFeig - rMin) / (rMax - rMin)) * plotW;

  const lines: SvgLineSpec[] = [
    {
      x1: feigX,
      y1: padY,
      x2: feigX,
      y2: padY + plotH,
      stroke: '#D6D1C3',
      strokeWidth: 0.65,
      strokeDasharray: '2,3',
    },
  ];

  const paths: SvgPathSpec[] = [
    {
      d: fineSegments.join(''),
      stroke: '#7A776C',
      strokeWidth: 0.85,
      opacity: 0.45,
      strokeLinecap: 'round',
    },
    {
      d: denseSegments.join(''),
      stroke: '#244E45',
      strokeWidth: 1.0,
      opacity: 0.88,
      strokeLinecap: 'round',
    },
  ];

  return {
    id: 'logistic-bifurcation',
    title: 'Logistic map bifurcation diagram',
    description:
      'Period-doubling cascade and onset of chaos in the logistic map x_{n+1} = r x_n (1 - x_n) for r in [2.88, 4.0].',
    caption: 'Fig. 1 · xₙ₊₁ = r xₙ(1 − xₙ), r ∈ [2.88, 4]',
    viewBoxWidth,
    viewBoxHeight,
    rects: [
      {
        x: padX,
        y: padY,
        width: plotW,
        height: plotH,
        fill: 'none',
        stroke: '#DCD7CA',
        strokeWidth: 0.75,
      },
    ],
    lines,
    paths,
  };
}
