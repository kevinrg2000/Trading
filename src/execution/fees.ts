import { DEFAULT_FEE_RATE } from '../config/constants';
export const calcFee = (notional: number, feeRate = DEFAULT_FEE_RATE): number => notional * feeRate;
