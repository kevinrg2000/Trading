import { RiskEngine } from '../risk/risk-engine';

export const riskCheck = (engine: RiskEngine): boolean => engine.allowTrade({ openCount: 0, symbolExposure: 0.1, maxOpen: 5, maxSymbolExposure: 0.5, dailyPnlPct: 0, flashCrash: false, circuitBreaker: false });
