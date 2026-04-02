export interface OnchainProvider { name: string; score(symbol: string): Promise<number> }
