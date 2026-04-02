import { DEFAULT_FEE_BPS } from '../config/constants';
export const calcFee = (notional: number, feeBps = DEFAULT_FEE_BPS): number => (notional * feeBps) / 10000;
