import { clamp } from '../../lib/math';

export class CapitalAllocator {
  allocate(scores: Record<string, number>, drawdowns: Record<string, number>, maxExposurePct: number): Record<string, number> {
    const adjusted = Object.entries(scores).map(([name, score]) => {
      const dd = drawdowns[name] ?? 0;
      const value = Math.max(0, score - dd * 0.5);
      return [name, value] as const;
    });
    const total = adjusted.reduce((acc, [, v]) => acc + v, 0) || 1;
    return Object.fromEntries(adjusted.map(([name, v]) => [name, clamp((v / total) * maxExposurePct, 0, maxExposurePct)]));
  }
}
