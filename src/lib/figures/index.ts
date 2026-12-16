import { generateHilbertFigure } from './hilbert';
import { generateHyperbolicFigure } from './hyperbolic';
import { generateContourFigure } from './contour';
import { generateSurfaceFigure } from './surface';
import { generateBifurcationFigure } from './bifurcation';
import type { MathematicalFigure } from './types';

export type FigureKey = 'hyperbolic' | 'hilbert' | 'contour' | 'surface' | 'bifurcation';

export const figureGenerators: Record<FigureKey, () => MathematicalFigure> = {
  hyperbolic: () => generateHyperbolicFigure(7, 3, 4),
  hilbert: generateHilbertFigure,
  contour: generateContourFigure,
  surface: generateSurfaceFigure,
  bifurcation: generateBifurcationFigure,
};

export function getFigure(key: FigureKey): MathematicalFigure {
  return figureGenerators[key]();
}

export type { MathematicalFigure } from './types';
export {
  generateHyperbolicFigure,
  generateHilbertFigure,
  generateContourFigure,
  generateSurfaceFigure,
  generateBifurcationFigure,
};
