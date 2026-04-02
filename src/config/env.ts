import { config } from 'dotenv';
import { z } from 'zod';

config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  LOG_LEVEL: z.string().default('info'),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  SUPABASE_DB_URL: z.string().min(10),
  BINANCE_API_KEY: z.string().default(''),
  BINANCE_API_SECRET: z.string().default(''),
  BINANCE_WS_BASE_URL: z.string().url().default('wss://stream.binance.com:9443/ws'),
  BINANCE_REST_BASE_URL: z.string().url().default('https://api.binance.com'),
  DEFAULT_SYMBOL: z.string().default('BTCUSDT'),
  DEFAULT_INTERVAL: z.string().default('1m'),
  ENABLE_LIVE_TRADING: z.coerce.boolean().default(false),
  ENABLE_SENTIMENT: z.coerce.boolean().default(true),
  ENABLE_ONCHAIN: z.coerce.boolean().default(true),
  MAX_DAILY_DRAWDOWN_PCT: z.coerce.number().default(5),
  MAX_POSITION_RISK_PCT: z.coerce.number().default(1),
  PAPER_START_BALANCE: z.coerce.number().default(10000),
  ATR_PERIOD: z.coerce.number().default(14),
  TRAILING_STOP_ATR_MULTIPLIER: z.coerce.number().default(2),
});

export type AppEnv = z.infer<typeof envSchema>;
export const env = envSchema.parse(process.env);
