export const aggregateSentiment = (scores: Array<{ score: number; confidence: number }>): number => {
  const weighted = scores.reduce((acc, s) => acc + s.score * s.confidence, 0);
  const conf = scores.reduce((acc, s) => acc + s.confidence, 0);
  return conf === 0 ? 0 : Math.max(-1, Math.min(1, weighted / conf));
};
