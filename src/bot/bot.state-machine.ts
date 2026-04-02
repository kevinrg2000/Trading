export type BotState = 'idle' | 'running' | 'stopped' | 'error';

export class BotStateMachine {
  private state: BotState = 'idle';
  get current(): BotState { return this.state; }
  start(): void { this.state = 'running'; }
  stop(): void { this.state = 'stopped'; }
  fail(): void { this.state = 'error'; }
}
