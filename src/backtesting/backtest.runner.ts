import { BacktestEngine } from './backtest.engine';

const csv = process.argv[2];
if (!csv) throw new Error('Usage: pnpm backtest <csv-path>');
const result = new BacktestEngine().runCsv(csv);
console.log(JSON.stringify(result, null, 2));
