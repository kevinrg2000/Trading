/**
 * reset.ts — Wipe all state and start fresh.
 *
 * What it does:
 *   1. Deletes all rows from the `trades` table in Supabase
 *   2. Resets adaptive thresholds to defaults
 *   3. Clears trade_history.json (Brain's short-term memory)
 *
 * Usage:
 *   npx ts-node scripts/reset.ts
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { writeFileSync, existsSync, unlinkSync } from 'fs';

const SUPABASE_URL = process.env['SUPABASE_URL'] ?? '';
const SUPABASE_KEY = process.env['SUPABASE_SERVICE_KEY'] ?? '';
const HISTORY_FILE = process.env['TRADE_HISTORY_FILE'] ?? 'trade_history.json';

const DEFAULT_THRESHOLDS = {
  id:                    1,
  rsi_oversold:          30,
  rsi_overbought:        70,
  macd_confirm_required: false,
  bb_bounce_confirm:     false,
  min_confidence:        0.55,
  updated_at:            Date.now(),
};

async function reset() {
  console.log('━━━ BotWOW Reset ━━━\n');

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('ERROR: SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env');
    process.exit(1);
  }

  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

  // 1. Delete all trades
  console.log('1. Deleting all trades from Supabase...');
  const { error: delErr, count } = await db
    .from('trades')
    .delete({ count: 'exact' })
    .neq('id', '00000000-0000-0000-0000-000000000000'); // delete all rows

  if (delErr) {
    console.error('   ERROR deleting trades:', delErr.message);
    process.exit(1);
  }
  console.log(`   ✓ ${count ?? 0} trade(s) deleted\n`);

  // 2. Reset adaptive thresholds to defaults
  console.log('2. Resetting adaptive thresholds to defaults...');
  const { error: threshErr } = await db
    .from('thresholds')
    .upsert({ ...DEFAULT_THRESHOLDS, updated_at: Date.now() }, { onConflict: 'id' });

  if (threshErr) {
    console.error('   ERROR resetting thresholds:', threshErr.message);
    process.exit(1);
  }
  console.log('   ✓ Thresholds reset to:');
  console.log(`     rsiOversold:   ${DEFAULT_THRESHOLDS.rsi_oversold}`);
  console.log(`     rsiOverbought: ${DEFAULT_THRESHOLDS.rsi_overbought}`);
  console.log(`     minConfidence: ${DEFAULT_THRESHOLDS.min_confidence}`);
  console.log(`     macdRequired:  ${DEFAULT_THRESHOLDS.macd_confirm_required}\n`);

  // 3. Clear trade_history.json
  console.log(`3. Clearing ${HISTORY_FILE}...`);
  if (existsSync(HISTORY_FILE)) {
    unlinkSync(HISTORY_FILE);
    console.log('   ✓ File deleted\n');
  } else {
    console.log('   ✓ File did not exist — nothing to clear\n');
  }

  console.log('━━━ Reset complete — you can now run npm run dev ━━━');
}

reset().catch(err => {
  console.error('Fatal error during reset:', err);
  process.exit(1);
});
