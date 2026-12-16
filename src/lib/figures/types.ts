export interface SvgPathSpec {
  d: string;
  stroke: string;
  strokeWidth: number;
  opacity?: number;
  fill?: string;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeDasharray?: string;
}

export interface SvgLineSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  opacity?: number;
  strokeDasharray?: string;
}

export interface SvgCircleSpec {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

export interface SvgRectSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

export interface MathematicalFigure {
  id: string;
  title: string;
  description: string;
  caption: string;
  viewBoxWidth: number;
  viewBoxHeight: number;
  rects?: SvgRectSpec[];
  lines?: SvgLineSpec[];
  paths: SvgPathSpec[];
  circles?: SvgCircleSpec[];
}
