import { env } from '../config/env';

type QueryBuilder = {
  insert: (v: unknown) => QueryBuilder;
  upsert: (v: unknown) => Promise<unknown>;
  update: (v: unknown) => QueryBuilder;
  eq: (k: string, v: unknown) => Promise<unknown>;
  select: (v?: string) => QueryBuilder;
  single: () => Promise<{ data: Record<string, unknown>; error: null }>;
};

const makeMockBuilder = (): QueryBuilder => ({
  insert: () => makeMockBuilder(),
  upsert: async () => ({}),
  update: () => makeMockBuilder(),
  eq: async () => ({}),
  select: () => makeMockBuilder(),
  single: async () => ({ data: { id: 'mock-id' }, error: null }),
});

const makeMockClient = () => ({ from: () => makeMockBuilder() });

export const supabase = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pkg = require('@supabase/supabase-js') as { createClient: (url: string, key: string, opts: object) => unknown };
    return pkg.createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  } catch {
    return makeMockClient();
  }
})();
