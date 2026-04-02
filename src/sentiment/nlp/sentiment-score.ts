export const normalizeSentiment = (scores: number[]): number => {
  if (!scores.length) return 0;
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return Math.max(-1, Math.min(1, avg));
};
