import type { MathematicalFigure, SvgPathSpec } from './types';

interface Complex {
  x: number;
  y: number;
}

interface GeodesicCircle {
  cx: number;
  cy: number;
  r: number;
  isDiameter: boolean;
}

function normSq(z: Complex): number {
  return z.x * z.x + z.y * z.y;
}

function dist(a: Complex, b: Complex): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes the Euclidean circle orthogonal to the unit disk passing through
 * z1 and z2 (the unique Poincaré-disk hyperbolic geodesic between them).
 */
function geodesicThrough(z1: Complex, z2: Complex): GeodesicCircle {
  const det = 2 * (z1.x * z2.y - z1.y * z2.x);
  if (Math.abs(det) < 1e-7) {
    return { cx: 0, cy: 0, r: Infinity, isDiameter: true };
  }
  const n1 = 1 + normSq(z1);
  const n2 = 1 + normSq(z2);
  const cx = (n1 * z2.y - n2 * z1.y) / det;
  const cy = (z1.x * n2 - z2.x * n1) / det;
  const r = Math.sqrt(Math.max(0, cx * cx + cy * cy - 1));
  return { cx, cy, r, isDiameter: false };
}

/**
 * Exact hyperbolic reflection across geodesic (z1, z2) via circle inversion.
 */
function reflectPoint(p: Complex, z1: Complex, z2: Complex): Complex {
  const g = geodesicThrough(z1, z2);
  if (g.isDiameter) {
    const dx = z2.x - z1.x;
    const dy = z2.y - z1.y;
    const lenSq = dx * dx + dy * dy;
    const dot = ((p.x - z1.x) * dx + (p.y - z1.y) * dy) / lenSq;
    const projX = z1.x + dot * dx;
    const projY = z1.y + dot * dy;
    return { x: 2 * projX - p.x, y: 2 * projY - p.y };
  }
  const dx = p.x - g.cx;
  const dy = p.y - g.cy;
  const scale = (g.r * g.r) / (dx * dx + dy * dy);
  return { x: g.cx + dx * scale, y: g.cy + dy * scale };
}

function pointKey(p: Complex): string {
  return `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`;
}

function edgeKey(a: Complex, b: Complex): string {
  const ka = pointKey(a);
  const kb = pointKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/**
 * Generates an exact {p, q} regular hyperbolic tessellation in the Poincaré disk
 * via recursive Möbius circle inversions across polygon edges.
 * Default: {7, 3} heptagonal hyperbolic tiling.
 */
export function generateHyperbolicFigure(p = 7, q = 3, maxDepth = 4): MathematicalFigure {
  const viewBoxWidth = 200;
  const viewBoxHeight = 200;
  const centerX = viewBoxWidth / 2;
  const centerY = viewBoxHeight / 2;
  const diskRadius = 95;

  // Euclidean circumradius of the central regular hyperbolic {p, q} polygon:
  // r0 = tanh(R_h / 2) = sqrt(cos(pi/p + pi/q) / cos(pi/p - pi/q))
  const r0 = Math.sqrt(
    Math.cos(Math.PI / p + Math.PI / q) / Math.cos(Math.PI / p - Math.PI / q)
  );

  // Rotate slightly so top vertex sits gracefully at -pi/2
  const initialVertices: Complex[] = [];
  for (let i = 0; i < p; i += 1) {
    const theta = -Math.PI / 2 + (2 * Math.PI * i) / p;
    initialVertices.push({ x: r0 * Math.cos(theta), y: r0 * Math.sin(theta) });
  }

  interface Tile {
    vertices: Complex[];
    center: Complex;
    depth: number;
  }

  const visitedTiles = new Set<string>();
  const queue: Tile[] = [];
  const edges = new Map<string, { a: Complex; b: Complex; depth: number }>();

  const rootTile: Tile = {
    vertices: initialVertices,
    center: { x: 0, y: 0 },
    depth: 0,
  };
  visitedTiles.add(pointKey(rootTile.center));
  queue.push(rootTile);

  let head = 0;
  while (head < queue.length) {
    const tile = queue[head];
    head += 1;

    for (let i = 0; i < p; i += 1) {
      const a = tile.vertices[i];
      const b = tile.vertices[(i + 1) % p];

      // Skip ultra-tiny boundary filaments below visual precision
      if (dist(a, b) * diskRadius < 1.6) continue;

      const ek = edgeKey(a, b);
      const existing = edges.get(ek);
      if (!existing || tile.depth < existing.depth) {
        edges.set(ek, { a, b, depth: tile.depth });
      }

      if (tile.depth < maxDepth) {
        const nextCenter = reflectPoint(tile.center, a, b);
        if (normSq(nextCenter) > 0.985) continue;
        const ck = pointKey(nextCenter);
        if (!visitedTiles.has(ck)) {
          visitedTiles.add(ck);
          const nextVertices = tile.vertices.map((v) => reflectPoint(v, a, b));
          queue.push({
            vertices: nextVertices,
            center: nextCenter,
            depth: tile.depth + 1,
          });
        }
      }
    }
  }

  // Group SVG arc commands by hyperbolic depth ring for graduated archival ink weight
  const depthBuckets: string[][] = Array.from({ length: maxDepth + 1 }, () => []);

  const toSvg = (z: Complex): { x: number; y: number } => ({
    x: centerX + z.x * diskRadius,
    y: centerY + z.y * diskRadius,
  });

  for (const { a, b, depth } of edges.values()) {
    const g = geodesicThrough(a, b);
    const sa = toSvg(a);
    const sb = toSvg(b);

    if (g.isDiameter || g.r > 250) {
      depthBuckets[depth].push(
        `M${sa.x.toFixed(2)},${sa.y.toFixed(2)}L${sb.x.toFixed(2)},${sb.y.toFixed(2)}`
      );
      continue;
    }

    const rSvg = g.r * diskRadius;
    // Determine minor-arc sweep direction from cross product (a - c) x (b - c)
    const cross = (a.x - g.cx) * (b.y - g.cy) - (a.y - g.cy) * (b.x - g.cx);
    const sweep = cross > 0 ? 1 : 0;

    depthBuckets[depth].push(
      `M${sa.x.toFixed(2)},${sa.y.toFixed(2)}A${rSvg.toFixed(2)},${rSvg.toFixed(2)} 0 0,${sweep} ${sb.x.toFixed(2)},${sb.y.toFixed(2)}`
    );
  }

  const ringStyles: Array<{ stroke: string; width: number; opacity: number }> = [
    { stroke: '#244E45', width: 1.05, opacity: 0.94 },
    { stroke: '#244E45', width: 0.85, opacity: 0.84 },
    { stroke: '#244E45', width: 0.68, opacity: 0.68 },
    { stroke: '#5C5A52', width: 0.52, opacity: 0.52 },
    { stroke: '#7B786D', width: 0.4, opacity: 0.36 },
  ];

  // Draw outer rings first so central rings sit crisply on top
  const paths: SvgPathSpec[] = [];
  for (let d = maxDepth; d >= 0; d -= 1) {
    const segs = depthBuckets[d];
    if (segs.length === 0) continue;
    const style = ringStyles[Math.min(d, ringStyles.length - 1)];
    paths.push({
      d: segs.join(''),
      stroke: style.stroke,
      strokeWidth: style.width,
      opacity: style.opacity,
      strokeLinecap: 'round',
    });
  }

  return {
    id: 'poincare-7-3',
    title: 'Poincaré disk {7, 3} hyperbolic tessellation',
    description:
      'Regular heptagonal {7, 3} hyperbolic tiling in the Poincaré disk model, constructed via exact Möbius circle inversions.',
    caption: 'Poincaré disk · {7, 3} tiling',
    viewBoxWidth,
    viewBoxHeight,
    paths,
    circles: [
      {
        cx: centerX,
        cy: centerY,
        r: diskRadius,
        fill: 'none',
        stroke: '#24241F',
        strokeWidth: 0.85,
        opacity: 0.55,
      },
    ],
  };
}
