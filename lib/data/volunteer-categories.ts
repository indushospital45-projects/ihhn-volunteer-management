import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne, type Queryable } from "../db";
import { ApiError } from "../api";

/** A volunteer category (Settings → Volunteer categories). */
export interface VolunteerCategory {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  colour: string;
  sort_order: number;
  is_active: boolean;
}

export interface VolunteerCategoryRow extends VolunteerCategory {
  volunteers: number;
}

const COLS = "vc.id, vc.name, vc.description, vc.icon, vc.colour, vc.sort_order, vc.is_active";

/** All categories in display order, with how many volunteers have each. */
export async function listVolunteerCategories(includeInactive = true): Promise<VolunteerCategoryRow[]> {
  return query<VolunteerCategoryRow>(
    `SELECT ${COLS}, (SELECT count(*) FROM volunteer_category_links l WHERE l.category_id = vc.id)::int AS volunteers
       FROM volunteer_categories vc ${includeInactive ? "" : "WHERE vc.is_active"}
      ORDER BY vc.sort_order, lower(vc.name)`,
  );
}

export async function getVolunteerCategory(id: string, client?: Queryable): Promise<VolunteerCategory | null> {
  return queryOne<VolunteerCategory>(`SELECT ${COLS} FROM volunteer_categories vc WHERE vc.id = $1`, [id], client);
}

/**
 * Options for the volunteer form: every active category, plus the volunteer's current ones that have been
 * deactivated since (they stay selected but cannot be newly chosen).
 */
export async function volunteerCategoryOptions(currentIds: string[] = []): Promise<VolunteerCategory[]> {
  return query<VolunteerCategory>(
    `SELECT ${COLS} FROM volunteer_categories vc WHERE vc.is_active OR vc.id = ANY($1::uuid[]) ORDER BY vc.sort_order, lower(vc.name)`,
    [currentIds],
  );
}

/** Ids of a volunteer's categories (in display order). */
export async function categoryIdsOfVolunteer(volunteerId: string, client?: Queryable): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT vc.id FROM volunteer_category_links l JOIN volunteer_categories vc ON vc.id = l.category_id
      WHERE l.volunteer_id = $1 ORDER BY vc.sort_order, lower(vc.name)`,
    [volunteerId],
    client,
  );
  return rows.map((r) => r.id);
}

/**
 * Saves a volunteer's categories exactly as `desired`. Every category must exist; a deactivated one is accepted
 * only when the volunteer already has it. Returns the category names before and after (for the audit log),
 * or null when nothing changed.
 */
export async function syncVolunteerCategories(
  client: PoolClient,
  volunteerId: string,
  desired: string[],
): Promise<{ from: string[]; to: string[] } | null> {
  const ids = Array.from(new Set(desired));
  const current = await categoryIdsOfVolunteer(volunteerId, client);
  const cats = await query<{ id: string; name: string; is_active: boolean; sort_order: number }>(
    "SELECT id, name, is_active, sort_order FROM volunteer_categories WHERE id = ANY($1::uuid[]) ORDER BY sort_order, lower(name)",
    [Array.from(new Set([...ids, ...current]))],
    client,
  );
  const byId = new Map(cats.map((c) => [c.id, c]));
  for (const id of ids) {
    const c = byId.get(id);
    if (!c) throw new ApiError(422, "A selected volunteer category no longer exists. Reload the page and try again.", { category_ids: "Not found" });
    if (!c.is_active && !current.includes(id)) {
      throw new ApiError(422, `"${c.name}" has been deactivated and cannot be newly selected.`, { category_ids: "Deactivated category" });
    }
  }
  const add = ids.filter((id) => !current.includes(id));
  const remove = current.filter((id) => !ids.includes(id));
  if (!add.length && !remove.length) return null;
  if (remove.length) await client.query("DELETE FROM volunteer_category_links WHERE volunteer_id = $1 AND category_id = ANY($2::uuid[])", [volunteerId, remove]);
  if (add.length) {
    await client.query(
      "INSERT INTO volunteer_category_links (volunteer_id, category_id) SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING",
      [volunteerId, add],
    );
  }
  const names = (list: string[]) => cats.filter((c) => list.includes(c.id)).map((c) => c.name);
  return { from: names(current), to: names(ids) };
}

/** Adds categories (import "Categories" column); existing ones are kept. Returns the number added. */
export async function addVolunteerCategories(client: PoolClient, volunteerId: string, ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const res = await client.query(
    "INSERT INTO volunteer_category_links (volunteer_id, category_id) SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING",
    [volunteerId, Array.from(new Set(ids))],
  );
  return res.rowCount ?? 0;
}

/**
 * SQL (alias v): the volunteer's categories as a JSON array [{id, name, icon, colour, is_active}] in display order.
 */
export const CATEGORIES_JSON_SQL = `COALESCE((SELECT json_agg(json_build_object('id', vc.id, 'name', vc.name, 'icon', vc.icon, 'colour', vc.colour, 'is_active', vc.is_active)
    ORDER BY vc.sort_order, lower(vc.name))
  FROM volunteer_category_links vcl JOIN volunteer_categories vc ON vc.id = vcl.category_id WHERE vcl.volunteer_id = v.id), '[]'::json)`;
