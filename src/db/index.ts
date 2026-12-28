import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_SQL_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08006',
]);

const PRE_EXECUTION_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', '57P03', '08001']);

function unwrapError(err: unknown): { message: string; code: string }[] {
  const chain: { message: string; code: string }[] = [];
  let current: unknown = err;
  const seen = new Set<unknown>();
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const rec = current as { message?: unknown; code?: unknown; cause?: unknown };
    chain.push({
      message: typeof rec.message === 'string' ? rec.message : '',
      code: typeof rec.code === 'string' ? rec.code : '',
    });
    current = rec.cause;
  }
  return chain;
}

export function isTransientDbError(err: unknown): boolean {
  for (const { message, code } of unwrapError(err)) {
    if (TRANSIENT_SQL_CODES.has(code)) return true;
    const lower = message.toLowerCase();
    if (
      lower.includes('connection terminated unexpectedly') ||
      lower.includes('connection terminated due to connection timeout') ||
      lower.includes('server closed the connection unexpectedly') ||
      lower.includes('client has encountered a connection error') ||
      lower.includes('terminating connection due to administrator command') ||
      lower.includes('the database system is starting up') ||
      lower.includes('the database system is shutting down')
    ) {
      return true;
    }
  }
  return false;
}

function isPreExecutionDbError(err: unknown): boolean {
  for (const { message, code } of unwrapError(err)) {
    if (PRE_EXECUTION_CODES.has(code)) return true;
    const lower = message.toLowerCase();
    if (
      lower.includes('connection terminated due to connection timeout') ||
      lower.includes('the database system is starting up')
    ) {
      return true;
    }
  }
  return false;
}

function isReadOnlyQueryArg(firstArg: unknown): boolean {
  const sqlText =
    typeof firstArg === 'string'
      ? firstArg
      : firstArg && typeof firstArg === 'object' && 'text' in firstArg && typeof (firstArg as { text?: unknown }).text === 'string'
        ? (firstArg as { text: string }).text
        : '';
  return /^\s*(select|with|show)\b/i.test(sqlText);
}

const RETRY_DELAYS_MS = [150, 450, 1000];

export const createPool = () => {
  if (!global._postgresPool) {
    const newPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 20000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 5000,
      allowExitOnIdle: true,
    });

    newPool.on('error', (err: Error & { code?: string }) => {
      if (isTransientDbError(err)) {
        // Cloud SQL Auth Proxy or scale-to-zero closed an idle socket; pg.Pool
        // automatically evicts this client and opens a fresh one on the next query.
        console.warn(`Idle SQL pool connection closed (${err.code || 'terminated'}).`);
        return;
      }
      console.error('Unexpected SQL pool client error:', err.message);
    });

    // Transparently retry read queries (and pre-execution connection failures on writes)
    // when Cloud SQL closes a stale idle socket or wakes from scale-to-zero.
    const rawQuery = newPool.query.bind(newPool) as (...args: unknown[]) => unknown;
    (newPool as unknown as { query: (...args: unknown[]) => unknown }).query = (...args: unknown[]) => {
      const lastArg = args[args.length - 1];
      if (typeof lastArg === 'function') {
        return rawQuery(...args);
      }
      const readOnly = isReadOnlyQueryArg(args[0]);
      return (async () => {
        let lastError: unknown;
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
          try {
            return await rawQuery(...args);
          } catch (err) {
            lastError = err;
            const retryable = readOnly ? isTransientDbError(err) : isPreExecutionDbError(err);
            if (!retryable || attempt === RETRY_DELAYS_MS.length) {
              throw err;
            }
            const delay = RETRY_DELAYS_MS[attempt]!;
            console.warn(
              `Transient SQL connection error (${attempt + 1}/${RETRY_DELAYS_MS.length}); retrying in ${delay}ms...`,
            );
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        }
        throw lastError;
      })();
    };

    global._postgresPool = newPool;
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export async function warmupDbConnection(): Promise<void> {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.warn('Database warmup deferred:', err instanceof Error ? err.message : String(err));
  }
}
