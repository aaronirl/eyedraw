export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  id: string;
  points: Point[];
  color: string;
  width: number;
  createdAt: number;
}

export const LINE_WIDTHS = [2, 6, 14] as const;
export type LineWidthIndex = 0 | 1 | 2;

export const COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#3b82f6", "#8b5cf6", "#ec4899", "#ffffff", "#64748b",
];
