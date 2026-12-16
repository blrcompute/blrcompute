/**
 * Programmatic 4th-order Runge-Kutta integrator for the Lorenz system:
 *   dx/dt = sigma * (y - x)
 *   dy/dt = x * (rho - z) - y
 *   dz/dt = x * y - beta * z
 *
 * Generates SVG path geometry for the (x, z) phase-space projection at build time.
 */

export interface AttractorFigureData {
  viewBoxWidth: number;
  viewBoxHeight: number;
  primaryPath: string;
  secondaryPath: string;
  equilibriumLeft: { x: number; y: number };
  equilibriumRight: { x: number; y: number };
  originX: number;
  axisBottomY: number;
  axisLeftX: number;
  axisTopY: number;
  axisRightX: number;
}

interface State {
  x: number;
  y: number;
  z: number;
}

const SIGMA = 10;
const RHO = 28;
const BETA = 8 / 3;

function derivatives(s: State): State {
  return {
    x: SIGMA * (s.y - s.x),
    y: s.x * (RHO - s.z) - s.y,
    z: s.x * s.y - BETA * s.z,
  };
}

function rk4Step(s: State, dt: number): State {
  const k1 = derivatives(s);
  const k2 = derivatives({
    x: s.x + 0.5 * dt * k1.x,
    y: s.y + 0.5 * dt * k1.y,
    z: s.z + 0.5 * dt * k1.z,
  });
  const k3 = derivatives({
    x: s.x + 0.5 * dt * k2.x,
    y: s.y + 0.5 * dt * k2.y,
    z: s.z + 0.5 * dt * k2.z,
  });
  const k4 = derivatives({
    x: s.x + dt * k3.x,
    y: s.y + dt * k3.y,
    z: s.z + dt * k3.z,
  });

  return {
    x: s.x + (dt / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
    y: s.y + (dt / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
    z: s.z + (dt / 6) * (k1.z + 2 * k2.z + 2 * k3.z + k4.z),
  };
}

function buildPolylinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  const segments: string[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const cmd = i === 0 ? 'M' : 'L';
    segments.push(`${cmd}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  return segments.join(' ');
}

export function generateLorenzFigure(): AttractorFigureData {
  const viewBoxWidth = 280;
  const viewBoxHeight = 196;
  const padLeft = 20;
  const padRight = 12;
  const padTop = 12;
  const padBottom = 20;

  const dt = 0.0075;
  const warmupSteps = 1200;
  const totalSteps = 3400;
  const stride = 2;

  let state: State = { x: 1.0, y: 1.0, z: 1.0 };
  for (let i = 0; i < warmupSteps; i += 1) {
    state = rk4Step(state, dt);
  }

  const rawPoints: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < totalSteps; i += 1) {
    state = rk4Step(state, dt);
    if (i % stride === 0) {
      rawPoints.push({ x: state.x, z: state.z });
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const pt of rawPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }

  const maxAbsX = Math.max(Math.abs(minX), Math.abs(maxX));
  const xMin = -maxAbsX * 1.06;
  const xMax = maxAbsX * 1.06;
  const zMin = Math.max(0, minZ - 2);
  const zMax = maxZ + 2.5;

  const plotW = viewBoxWidth - padLeft - padRight;
  const plotH = viewBoxHeight - padTop - padBottom;

  const mapX = (x: number) => padLeft + ((x - xMin) / (xMax - xMin)) * plotW;
  const mapY = (z: number) => padTop + (1 - (z - zMin) / (zMax - zMin)) * plotH;

  const mapped = rawPoints.map((pt) => ({ x: mapX(pt.x), y: mapY(pt.z) }));

  const splitIndex = Math.floor(mapped.length * 0.45);
  const secondaryPoints = mapped.slice(0, splitIndex + 1);
  const primaryPoints = mapped.slice(splitIndex);

  const eqCoord = Math.sqrt(BETA * (RHO - 1));
  const eqZ = RHO - 1;

  return {
    viewBoxWidth,
    viewBoxHeight,
    primaryPath: buildPolylinePath(primaryPoints),
    secondaryPath: buildPolylinePath(secondaryPoints),
    equilibriumLeft: { x: mapX(-eqCoord), y: mapY(eqZ) },
    equilibriumRight: { x: mapX(eqCoord), y: mapY(eqZ) },
    originX: mapX(0),
    axisBottomY: viewBoxHeight - padBottom,
    axisLeftX: padLeft,
    axisTopY: padTop,
    axisRightX: viewBoxWidth - padRight,
  };
}
