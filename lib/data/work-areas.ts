import "server-only";
import type { PoolClient } from "pg";
import { query, type Queryable } from "../db";
import { ApiError } from "../api";

export interface WorkArea {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface WorkAreaRow extends WorkArea {
  programs: number;
  activities: number;
}

/** All work areas in display order, with how often they are used. */
export async function listWorkAreas(includeInactive = true): Promise<WorkAreaRow[]> {
  return query<WorkAreaRow>(
    `SELECT w.id, w.name, w.sort_order, w.is_active,
            (SELECT count(*) FROM program_work_areas pw WHERE pw.work_area_id = w.id) AS programs,
            (SELECT count(*) FROM program_plan_activities a WHERE a.work_area_id = w.id) AS activities
       FROM work_areas w ${includeInactive ? "" : "WHERE w.is_active"}
      ORDER BY w.sort_order, lower(w.name)`,
  );
}

export async function getWorkArea(id: string): Promise<WorkArea | null> {
  const rows = await query<WorkArea>("SELECT id, name, sort_order, is_active FROM work_areas WHERE id = $1", [id]);
  return rows[0] ?? null;
}

/** Work areas selected for each program, in display order. */
export async function workAreasByProgram(programIds: string[], client?: Queryable): Promise<Map<string, WorkArea[]>> {
  const map = new Map<string, WorkArea[]>();
  if (!programIds.length) return map;
  const rows = await query<WorkArea & { program_id: string }>(
    `SELECT pw.program_id, w.id, w.name, w.sort_order, w.is_active
       FROM program_work_areas pw JOIN work_areas w ON w.id = pw.work_area_id
      WHERE pw.program_id = ANY($1::uuid[])
      ORDER BY w.sort_order, lower(w.name)`,
    [programIds],
    client,
  );
  for (const r of rows) {
    const { program_id, ...wa } = r;
    if (!map.has(program_id)) map.set(program_id, []);
    map.get(program_id)!.push(wa);
  }
  return map;
}

/**
 * Replaces a program's selected work areas (inside a transaction). Newly selected areas must be active;
 * an area cannot be removed while the program's plan activities, tagged people or assigned volunteers still use it.
 * `between` runs after new areas are added and before old ones are removed (e.g. saving the team per work area,
 * which may use the new areas and must first drop the assignments of removed ones).
 * Returns a short description of the change for the audit log, or null if nothing changed.
 */
export async function setProgramWorkAreas(client: PoolClient, programId: string, ids: string[], between?: () => Promise<void>): Promise<string | null> {
  const wanted = Array.from(new Set(ids));
  const current = (
    await client.query<{ id: string; name: string }>(
      "SELECT w.id, w.name FROM program_work_areas pw JOIN work_areas w ON w.id = pw.work_area_id WHERE pw.program_id = $1",
      [programId],
    )
  ).rows;
  const currentIds = new Set(current.map((c) => c.id));
  const add = wanted.filter((id) => !currentIds.has(id));
  const remove = current.filter((c) => !wanted.includes(c.id));

  let added: { id: string; name: string; is_active: boolean }[] = [];
  if (add.length) {
    added = (await client.query<{ id: string; name: string; is_active: boolean }>("SELECT id, name, is_active FROM work_areas WHERE id = ANY($1::uuid[])", [add])).rows;
    if (added.length !== add.length) throw new ApiError(422, "One of the selected work areas no longer exists.", { work_area_ids: "Not found" });
    const inactive = added.filter((w) => !w.is_active);
    if (inactive.length) {
      throw new ApiError(422, `${inactive.map((w) => w.name).join(", ")} ${inactive.length === 1 ? "is" : "are"} deactivated and cannot be newly selected.`, { work_area_ids: "Deactivated work area" });
    }
  }
  if (add.length) {
    await client.query("INSERT INTO program_work_areas(program_id, work_area_id) SELECT $1, unnest($2::uuid[])", [programId, add]);
  }
  if (between) await between();
  if (remove.length) {
    const staffed = (
      await client.query<{ name: string }>(
        `SELECT DISTINCT w.name FROM program_assignments a JOIN work_areas w ON w.id = a.work_area_id
          WHERE a.program_id = $1 AND a.work_area_id = ANY($2::uuid[])`,
        [programId, remove.map((r) => r.id)],
      )
    ).rows;
    if (staffed.length) {
      throw new ApiError(
        409,
        `${staffed.map((u) => u.name).join(", ")} cannot be removed because volunteers are still assigned to ${staffed.length === 1 ? "it" : "them"}. Remove them from the work area first.`,
        { work_area_ids: "Volunteers still assigned" },
      );
    }
    const used = (
      await client.query<{ name: string }>(
        `SELECT DISTINCT w.name FROM work_areas w
          WHERE w.id = ANY($2::uuid[])
            AND (EXISTS (SELECT 1 FROM program_plan_activities a WHERE a.program_id = $1 AND a.work_area_id = w.id)
              OR EXISTS (SELECT 1 FROM program_plan_assignees t WHERE t.program_id = $1 AND t.work_area_id = w.id))`,
        [programId, remove.map((r) => r.id)],
      )
    ).rows;
    if (used.length) {
      throw new ApiError(
        409,
        `${used.map((u) => u.name).join(", ")} cannot be removed because this program's plan still uses ${used.length === 1 ? "it" : "them"}. Change those activities and tagged people first.`,
        { work_area_ids: "Still used by the plan" },
      );
    }
    await client.query("DELETE FROM program_work_areas WHERE program_id = $1 AND work_area_id = ANY($2::uuid[])", [programId, remove.map((r) => r.id)]);
  }
  const parts: string[] = [];
  if (added.length) parts.push(`added ${added.map((w) => w.name).join(", ")}`);
  if (remove.length) parts.push(`removed ${remove.map((w) => w.name).join(", ")}`);
  return parts.length ? parts.join("; ") : null;
}

export async function programWorkAreas(programId: string, client?: Queryable): Promise<WorkArea[]> {
  return (await workAreasByProgram([programId], client)).get(programId) ?? [];
}
