import { RiskEngine } from '../risk/risk-engine';

export const runRiskMonitorJob = (): boolean => {
  const risk = new RiskEngine();
  return risk.shouldStopTrading(10000, 9800);
};
