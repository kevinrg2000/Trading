import { clamp } from '../../lib/math';

export interface AllocationInput {
  name: string;
  recentScore: number;
  drawdown: number;
}

export const allocateCapital = (rows: AllocationInput[]): Record<string, number> => {
  const raw = rows.map((r) => ({ name: r.name, score: clamp(r.recentScore - r.drawdown, 0, 1) }));
  const total = raw.reduce((a, b) => a + b.score, 0) || 1;
  return Object.fromEntries(raw.map((r) => [r.name, r.score / total]));
};
