export const realizedPnl = (entry: number, exit: number, qty: number, fees: number): number => (exit - entry) * qty - fees;
