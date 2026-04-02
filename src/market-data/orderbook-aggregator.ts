export interface OrderbookLevel { p: string; q: string }
export const aggregateDepth = (bids: OrderbookLevel[], asks: OrderbookLevel[]): { bidNotional: number; askNotional: number } => ({
  bidNotional: bids.reduce((a, b) => a + Number(b.p) * Number(b.q), 0),
  askNotional: asks.reduce((a, b) => a + Number(b.p) * Number(b.q), 0),
});
