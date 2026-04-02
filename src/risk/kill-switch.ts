export class KillSwitch {
  shouldTriggerFlashCrash(lastPrice: number, currentPrice: number, thresholdPct: number): boolean {
    return ((lastPrice - currentPrice) / lastPrice) * 100 >= thresholdPct;
  }

  shouldTriggerCircuitBreaker(orderFailures: number, threshold: number, wsConnected: boolean): boolean {
    return orderFailures >= threshold || !wsConnected;
  }
}
