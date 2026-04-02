export interface SentimentProvider {
  name: string;
  score(symbol: string): Promise<number>;
}
