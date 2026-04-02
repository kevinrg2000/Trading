export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
export const pct = (a: number, b: number): number => (b === 0 ? 0 : ((a - b) / b) * 100);
