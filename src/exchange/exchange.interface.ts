import { EventEmitter } from 'events';
export interface WsClient extends EventEmitter {
  connect(symbol: string, interval: string): void;
  close(): void;
}
