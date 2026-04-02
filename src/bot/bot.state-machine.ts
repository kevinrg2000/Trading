export type BotState = 'stopped' | 'running';
export class BotStateMachine {
  private state: BotState = 'stopped';
  start(): BotState { this.state = 'running'; return this.state; }
  stop(): BotState { this.state = 'stopped'; return this.state; }
  status(): BotState { return this.state; }
}
