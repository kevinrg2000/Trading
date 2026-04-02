import { OrderBookTop } from '../types';
export const microPrice = (ob: OrderBookTop): number => {
  const total = ob.bidDepth + ob.askDepth;
  if (total === 0) return (ob.bestAsk + ob.bestBid) / 2;
  return (ob.bestAsk * ob.bidDepth + ob.bestBid * ob.askDepth) / total;
};
