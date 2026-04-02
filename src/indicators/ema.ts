export const ema = (values: number[], period: number): number[] => {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  return values.reduce<number[]>((acc, v, i) => {
    if (i === 0) acc.push(v);
    else acc.push(v * k + acc[i - 1] * (1 - k));
    return acc;
  }, []);
};
