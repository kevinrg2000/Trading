export const atr = (highs: number[], lows: number[], closes: number[], period = 14): number => {
  if (highs.length < 2 || lows.length < 2 || closes.length < 2) return 0;
  const trs: number[] = [];
  for (let i = 1; i < highs.length; i += 1) {
    trs.push(Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1]), Math.abs(lows[i] - closes[i - 1])));
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
};
