export class TrailingStop {
  nextLongStop(currentStop: number, price: number, atr: number, multiplier: number): number {
    return Math.max(currentStop, price - atr * multiplier);
  }
}
