export interface KillSwitchState {
  flashCrash: boolean;
  dailyLoss: boolean;
  circuitBreaker: boolean;
}

export const shouldKill = (state: KillSwitchState): boolean => state.flashCrash || state.dailyLoss || state.circuitBreaker;
