export interface OnchainProvider { name: string; fetch(symbol: string): Promise<{ score: number; payload: object }>; }
