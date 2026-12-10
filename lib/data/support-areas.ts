import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne, type Queryable } from "../db";
import { ApiError } from "../api";

/** One option of "Which area would you like to support?" (Settings → Support areas). */
export interface SupportArea {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  /** the "Other" option: needs a description (support_area_other) */
  is_other: boolean;
}

export interface SupportAreaRow extends SupportArea {
  volunteers: number;
}

/** A volunteer's chosen support area, as shown on the profile (chips). */
export interface SupportAreaChip {
  id: string;
  name: string;
  is_other: boolean;
  is_active: boolean;
}

/** All options in display order, with how many volunteers chose each. */
export async function listSupportAreas(includeInactive = true): Promise<SupportAreaRow[]> {
  return query<SupportAreaRow>(
    `SELECT sa.id, sa.name, sa.sort_order, sa.is_active, sa.is_other,
            (SELECT count(*) FROM volunteer_support_area_links l WHERE l.support_area_id = sa.id)::int AS volunteers
       FROM support_areas sa ${includeInactive ? "" : "WHERE sa.is_active"}
      ORDER BY sa.sort_order, lower(sa.name)`,
  );
}

export async function getSupportArea(id: string, client?: Queryable): Promise<SupportArea | null> {
  return queryOne<SupportArea>("SELECT id, name, sort_order, is_active, is_other FROM support_areas WHERE id = $1", [id], client);
}

/**
 * Options for the volunteer form: every active option, plus the volunteer's current options that have been
 * deactivated since (they stay selected but cannot be newly chosen).
 */
export async function supportAreaOptions(currentIds: string[] = []): Promise<SupportArea[]> {
  return query<SupportArea>(
    `SELECT id, name, sort_order, is_active, is_other FROM support_areas
      WHERE is_active OR id = ANY($1::uuid[]) ORDER BY sort_order, lower(name)`,
    [currentIds],
  );
}

/** Ids of a volunteer's support areas (in display order). */
export async function supportAreaIdsOfVolunteer(volunteerId: string, client?: Queryable): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT sa.id FROM volunteer_support_area_links l JOIN support_areas sa ON sa.id = l.support_area_id
      WHERE l.volunteer_id = $1 ORDER BY sa.sort_order, lower(sa.name)`,
    [volunteerId],
    client,
  );
  return rows.map((r) => r.id);
}

/**
 * Checks and normalises a volunteer's support areas before saving (only when `support_area_ids` is sent):
 * every option must exist; a deactivated option is accepted only when the volunteer already had it;
 * when "Other" is ticked it needs a description, otherwise the description is cleared.
 * `previousIds` are the volunteer's current options (empty for new volunteers).
 */
export async function resolveSupportAreas(
  d: { support_area_ids?: string[]; support_area_other?: string | null },
  previousIds: string[],
  client?: Queryable,
): Promise<SupportArea[] | null> {
  if (d.support_area_ids === undefined) return null;
  const ids = d.support_area_ids;
  const areas = ids.length
    ? await query<SupportArea>("SELECT id, name, sort_order, is_active, is_other FROM support_areas WHERE id = ANY($1::uuid[])", [ids], client)
    : [];
  const byId = new Map(areas.map((a) => [a.id, a]));
  for (const id of ids) {
    const a = byId.get(id);
    if (!a) throw new ApiError(422, "A selected support area no longer exists. Reload the page and try again.", { support_area_ids: "Not found" });
    if (!a.is_active && !previousIds.includes(id)) {
      throw new ApiError(422, `"${a.name}" has been deactivated and cannot be newly selected.`, { support_area_ids: "Deactivated option" });
    }
  }
  if (areas.some((a) => a.is_other)) {
    if (!d.support_area_other || !d.support_area_other.trim()) {
      throw new ApiError(422, "Please describe the area you would like to support.", { support_area_other: "Please describe the area" });
    }
  } else {
    d.support_area_other = null;
  }
  return areas;
}

/**
 * Saves a volunteer's support areas exactly as `desired` (call resolveSupportAreas() first). Returns the option
 * names before and after (for the audit log), or null when nothing changed.
 */
export async function syncVolunteerSupportAreas(
  client: PoolClient,
  volunteerId: string,
  desired: string[],
): Promise<{ from: string[]; to: string[] } | null> {
  const ids = Array.from(new Set(desired));
  const current = await supportAreaIdsOfVolunteer(volunteerId, client);
  const add = ids.filter((id) => !current.includes(id));
  const remove = current.filter((id) => !ids.includes(id));
  if (!add.length && !remove.length) return null;
  if (remove.length) await client.query("DELETE FROM volunteer_support_area_links WHERE volunteer_id = $1 AND support_area_id = ANY($2::uuid[])", [volunteerId, remove]);
  if (add.length) {
    await client.query(
      "INSERT INTO volunteer_support_area_links (volunteer_id, support_area_id) SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING",
      [volunteerId, add],
    );
  }
  const names = await query<{ id: string; name: string }>(
    "SELECT id, name FROM support_areas WHERE id = ANY($1::uuid[]) ORDER BY sort_order, lower(name)",
    [Array.from(new Set([...ids, ...current]))],
    client,
  );
  const pick = (list: string[]) => names.filter((n) => list.includes(n.id)).map((n) => n.name);
  return { from: pick(current), to: pick(ids) };
}

/**
 * SQL (alias v): the volunteer's support areas as a JSON array [{id, name, is_other, is_active}] in display order.
 */
export const SUPPORT_AREAS_JSON_SQL = `COALESCE((SELECT json_agg(json_build_object('id', sa.id, 'name', sa.name, 'is_other', sa.is_other, 'is_active', sa.is_active)
    ORDER BY sa.sort_order, lower(sa.name))
  FROM volunteer_support_area_links vsal JOIN support_areas sa ON sa.id = vsal.support_area_id WHERE vsal.volunteer_id = v.id), '[]'::json)`;

/**
 * SQL (alias v): the volunteer's support areas as text, "Event Organization, Other – Community radio" (Other shows
 * its description). NULL when none were chosen.
 */
export const SUPPORT_AREAS_TEXT_SQL = `(SELECT string_agg(CASE WHEN sa.is_other THEN COALESCE(sa.name || ' – ' || v.support_area_other, sa.name) ELSE sa.name END, ', '
    ORDER BY sa.sort_order, lower(sa.name))
  FROM volunteer_support_area_links vsal JOIN support_areas sa ON sa.id = vsal.support_area_id WHERE vsal.volunteer_id = v.id)`;
