# Binance Quant Bot MVP (Node.js + TypeScript + Supabase)

Bot modular de trading cripto para Binance con **paper trading por defecto**, persistencia total en Supabase, API de control, motor de estrategias, gestión de riesgo estricta y backtesting.

## Decisiones técnicas clave
- Arquitectura por dominios desacoplados (market-data, exchange, strategies, risk, execution, portfolio, backtesting, storage, api, observability).
- Supabase como DB principal con migraciones SQL versionadas y políticas RLS.
- Arranque seguro: `ENABLE_LIVE_TRADING=false` por defecto.
- Live trading bloqueado por guard explícito de credenciales.
- Estrategias pluggable con interfaz común + clasificador de régimen para reasignación.

## Arquitectura (resumen)
- `src/exchange`: clientes Binance WS/REST, reconexión, heartbeat, normalización.
- `src/market-data`: ingesta en memoria para señales en tiempo real.
- `src/strategies`: momentum, mean reversion, stat arb simplificada, allocator y regime classifier.
- `src/risk`: sizing, trailing stop, drawdown guard, kill switch, límites de exposición.
- `src/execution`: router paper/live, fees y slippage.
- `src/storage`: repositorios Supabase para market data, señales, órdenes, posiciones, riesgo, backtests.
- `src/api`: rutas health/control/config/backtest.
- `src/backtesting`: motor CSV, métricas y persistencia.

## Requisitos
- Node.js 20+
- pnpm
- Supabase CLI

## Variables de entorno
1. Copia `.env.example` a `.env`.
2. Completa credenciales de Supabase y Binance.

> Seguridad: no subir `.env` al repositorio.

## Base de datos (Supabase)
Migraciones incluidas en `supabase/migrations`:
- `0001_init.sql`: esquema completo (tablas/enums/constraints)
- `0002_rls.sql`: RLS + políticas
- `0003_indexes.sql`: índices
- `0004_views_and_functions.sql`: vistas y funciones útiles

### Flujo local Supabase
```bash
pnpm supabase:start
pnpm supabase:reset
```

## Comandos principales
```bash
pnpm install
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm test
pnpm test:unit
pnpm test:integration
pnpm backtest data/sample.csv
pnpm bot:start
```

## API de control
- `GET /health`
- `GET /bot/status`
- `POST /bot/start`
- `POST /bot/stop`
- `GET /bot/config`
- `POST /bot/config`
- `POST /backtest/run`
- `GET /backtest/:id`

## Paper trading (por defecto)
- Simula fills con slippage y fees.
- Actualiza balance/posición.
- Persiste eventos y market data en Supabase.

## Live trading (bajo tu riesgo)
Solo habilitar si entiendes el riesgo operativo/financiero:
1. `ENABLE_LIVE_TRADING=true`
2. Definir `BINANCE_API_KEY` y `BINANCE_API_SECRET`
3. Probar primero en Binance sandbox.

## Backtesting
- Entrada CSV OHLCV (`data/sample.csv` incluido).
- Métricas: total return, max drawdown, win rate, sharpe simplificado, equity curve.
- Resultados guardados en `backtest_runs` y `backtest_results`.

## Supuestos y limitaciones MVP
- Live broker está protegido y preparado, pero el flujo de orden firmada Binance no se activa sin habilitación explícita.
- Estrategias cuantitativas iniciales simples para validar pipeline E2E.
- No hay dashboard UI; observabilidad actual via logs estructurados + tablas de eventos.

## Siguientes pasos sugeridos
- Añadir autenticación por usuario final y dashboard.
- Añadir optimización de parámetros por walk-forward.
- Integrar providers reales de sentiment/on-chain con manejo de cuotas.
- Extender risk engine con límites por volatilidad intradía y latencia exchange.
