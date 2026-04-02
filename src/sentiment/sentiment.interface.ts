export interface SentimentProvider {
  name: string;
  fetch(symbol: string): Promise<{ score: number; confidence: number; payload: object }>;
}
