export interface BinanceKlineEvent {
  e: 'kline';
  E: number;
  s: string;
  k: { t: number; T: number; i: string; o: string; h: string; l: string; c: string; v: string; x: boolean };
}
