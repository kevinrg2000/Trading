export const canOpenPosition = (openCount: number, maxOpen: number, symbolExposure: number, maxSymbolExposure: number): boolean =>
  openCount < maxOpen && symbolExposure <= maxSymbolExposure;
