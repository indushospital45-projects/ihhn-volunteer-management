import "server-only";
import type { PoolClient } from "pg";
import { ApiError, notFound } from "./api";

/** A count query (one $1 = record id) and how to describe its rows, e.g. ["volunteer", "volunteers"]. */
export type DependentCheck = [sql: string, label: [singular: string, plural: string]];

/**
 * Locks the row, counts its dependents and throws a 409 listing them if any exist.
 * Run inside transaction() so nothing new can be attached between the check and the DELETE.
 * (Foreign keys with ON DELETE RESTRICT remain the final safety net.)
 */
export async function lockAndCheckDependents(
  client: PoolClient,
  table: string,
  id: string,
  what: string,
  checks: DependentCheck[],
  hint: string,
): Promise<void> {
  const locked = await client.query(`SELECT 1 FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
  if (!locked.rowCount) throw notFound(what.charAt(0).toUpperCase() + what.slice(1));
  const found: string[] = [];
  for (const [sql, [one, many]] of checks) {
    const n = Number((await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${sql}) x`, [id])).rows[0]?.n ?? 0);
    if (n > 0) found.push(`${n} ${n === 1 ? one : many}`);
  }
  if (found.length) {
    throw new ApiError(409, `This ${what} cannot be deleted because it still has ${listJoin(found)}. ${hint}`);
  }
}

function listJoin(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
