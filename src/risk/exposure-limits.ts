export class ExposureLimits {
  canOpen(currentOpen: number, maxOpen: number): boolean { return currentOpen < maxOpen; }
  symbolExposureAllowed(symbolExposurePct: number, maxSymbolExposurePct: number): boolean { return symbolExposurePct <= maxSymbolExposurePct; }
}
