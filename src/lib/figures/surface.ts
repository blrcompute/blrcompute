import type { MathematicalFigure, SvgPathSpec } from './types';

/**
 * Damped radial sinc interference surface:
 *   z(x, y) = cos(1.65 * r) * exp(-0.24 * r^2), r = sqrt(x^2 + y^2)
 */
function surfaceZ(x: number, y: number): number {
  const r2 = x * x + y * y;
  const r = Math.sqrt(r2);
  return Math.cos(1.75 * r) * Math.exp(-0.22 * r2);
}

export function generateSurfaceFigure(): MathematicalFigure {
  const viewBoxWidth = 220;
  const viewBoxHeight = 180;

  const gridN = 22;
  const domain = 2.6;

  // Isometric-like orthographic projection
  const yaw = Math.PI / 5.2;
  const pitch = Math.PI / 4.4;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const project = (x: number, y: number, z: number): { x: number; y: number } => {
    const rx = x * cosY - y * sinY;
    const ry = x * sinY + y * cosY;
    const px = rx;
    const py = ry * sinP - z * cosP * 1.45;
    return {
      x: viewBoxWidth / 2 + px * 29.5,
      y: viewBoxHeight / 2 + 12 + py * 29.5,
    };
  };

  const uPaths: string[] = [];
  const vPaths: string[] = [];

  for (let i = 0; i <= gridN; i += 1) {
    const u = -domain + (2 * domain * i) / gridN;
    const segs: string[] = [];
    for (let j = 0; j <= gridN; j += 1) {
      const v = -domain + (2 * domain * j) / gridN;
      const p = project(u, v, surfaceZ(u, v));
      segs.push(`${j === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    uPaths.push(segs.join(' '));
  }

  for (let j = 0; j <= gridN; j += 1) {
    const v = -domain + (2 * domain * j) / gridN;
    const segs: string[] = [];
    for (let i = 0; i <= gridN; i += 1) {
      const u = -domain + (2 * domain * i) / gridN;
      const p = project(u, v, surfaceZ(u, v));
      segs.push(`${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    vPaths.push(segs.join(' '));
  }

  const paths: SvgPathSpec[] = [
    {
      d: vPaths.join(' '),
      stroke: '#8E8A7E',
      strokeWidth: 0.65,
      opacity: 0.55,
      strokeLinejoin: 'round',
    },
    {
      d: uPaths.join(' '),
      stroke: '#244E45',
      strokeWidth: 0.8,
      opacity: 0.86,
      strokeLinejoin: 'round',
    },
  ];

  return {
    id: 'numerical-surface',
    title: 'Three-dimensional numerical wireframe surface',
    description:
      'Orthographic projection of a damped radial cosine mesh z(x, y) = cos(1.75 r) exp(-0.22 r^2).',
    caption: 'Fig. 1 · Surface z = cos(kr) e^(-αr²)',
    viewBoxWidth,
    viewBoxHeight,
    paths,
  };
}
