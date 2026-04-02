export const applySlippage = (price: number, bps: number, isBuy: boolean): number => {
  const factor = bps / 10000;
  return isBuy ? price * (1 + factor) : price * (1 - factor);
};
