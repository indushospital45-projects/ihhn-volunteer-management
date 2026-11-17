import "server-only";
import { Pool, types, type PoolClient } from "pg";

// Return DATE columns as 'YYYY-MM-DD' strings (no timezone shifting),
// timestamps as ISO strings, and bigint/numeric as numbers.
types.setTypeParser(1082, (v: string) => v);
types.setTypeParser(1114, (v: string) => new Date(v + "Z").toISOString());
types.setTypeParser(1184, (v: string) => new Date(v).toISOString());
types.setTypeParser(20, (v: string) => parseInt(v, 10));
types.setTypeParser(1700, (v: string) => parseFloat(v));

declare global {
  // eslint-disable-next-line no-var
  var __ihhnPool: Pool | undefined;
}

function getPool(): Pool {
  if (!globalThis.__ihhnPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured. See .env.example.");
    }
    globalThis.__ihhnPool = new Pool({
      connectionString,
      max: Number(process.env.DB_POOL_MAX || 5),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 15_000,
    });
  }
  return globalThis.__ihhnPool;
}

export type Queryable = Pick<PoolClient, "query">;

export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
  client?: Queryable,
): Promise<T[]> {
  const res = await (client ?? getPool()).query(text, params);
  return res.rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
  client?: Queryable,
): Promise<T | null> {
  const rows = await query<T>(text, params, client);
  return rows[0] ?? null;
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Small helper to build parameterised WHERE clauses. */
export class SqlBuilder {
  params: unknown[] = [];
  conditions: string[] = [];

  /** Adds a value and returns its placeholder ($n). */
  p(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  where(condition: string) {
    this.conditions.push(condition);
    return this;
  }

  whereSql(): string {
    return this.conditions.length ? `WHERE ${this.conditions.join(" AND ")}` : "";
  }

  andSql(): string {
    return this.conditions.length ? ` AND ${this.conditions.join(" AND ")}` : "";
  }
}
