# Binance Quant Bot MVP (Node.js + TypeScript + Supabase)

Bot modular para trading en Binance con **paper trading por defecto**, ingestión WS en tiempo real, motor de estrategias desacoplado, risk engine, API de control y backtesting.

## Decisiones técnicas
- Fastify para API mínima y rápida.
- Supabase/Postgres como storage primario con migraciones SQL versionadas.
- Arquitectura por dominios para mantener testabilidad y extensión futura.
- Live trading implementado pero bloqueado por `ENABLE_LIVE_TRADING=false` por defecto.

## Módulos
- `market-data`: ingesta ws kline/trade/depth + persistencia
- `exchange`: cliente Binance REST + WS con reconexión/heartbeat
- `strategies`: momentum, mean reversion, stat-arb simplificada
- `risk`: sizing, trailing stop, drawdown guard, kill switch
- `execution`: paper broker, fees/slippage, live guard
- `backtesting`: engine CSV, fill simulator, métricas
- `api`: health/status/control/config/backtest
- `storage`: repositorios Supabase
- `sentiment`/`onchain`: providers mock + agregación persistida

## Setup local
```bash
pnpm install
cp .env.example .env
pnpm supabase:start
pnpm supabase:reset
pnpm dev
```

## Comandos
```bash
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm test
pnpm backtest ./data/sample.csv
pnpm bot:start
pnpm supabase:start
pnpm supabase:stop
pnpm supabase:reset
```

## Supabase
Migraciones en `supabase/migrations`. Seed mínimo en `supabase/seed.sql`.

## Paper trading
Por defecto usa `PaperBroker` con slippage y fee.

## Live trading (bajo tu riesgo)
1. `ENABLE_LIVE_TRADING=true`
2. Define `BINANCE_API_KEY` y `BINANCE_API_SECRET`
3. Verifica en testnet antes de producción.

## API
- `GET /health`
- `GET /bot/status`
- `POST /bot/start`
- `POST /bot/stop`
- `GET /bot/config`
- `POST /bot/config`
- `POST /backtest/run`
- `GET /backtest/:id`

## Limitaciones MVP
- Estrategias iniciales simplificadas.
- On-chain/news/twitter reales listos para extender con credenciales.
- Persistencia de algunos módulos es básica para priorizar flujo E2E.

## Próximos pasos
- Añadir colas/event bus.
- Añadir optimización walk-forward y portfolio multi-activo completo.
- Añadir dashboards y alerting.
