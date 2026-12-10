import "server-only";
import { query, queryOne, SqlBuilder, transaction, type Queryable } from "../db";
import { ApiError } from "../api";
import { audit } from "../audit";
import {
  canManageChapter,
  canManageUnit,
  canReadUnit,
  canViewContactDetails,
  chapterScopeSql,
  scopeSql,
  type SessionUser,
} from "../permissions";
import { MEMBER_TYPE_LABELS, type MemberLevel, type MemberStatus, type MemberType } from "../constants";
export { MEMBER_LEVELS, MEMBER_LEVEL_LABELS, unitPath, type MemberLevel } from "../constants";
import { volunteerSchema, type UnitMemberCreateInput } from "../validation";
import { findDuplicates, insertVolunteer } from "./volunteers";

/**
 * Board / Executive / Non-Executive members of an affiliation or a chapter (table unit_members).
 * A row has exactly one unit: chapter_id (an affiliation, table chapters) or sub_chapter_id (a chapter).
 */

/** The unit a membership belongs to. `affiliationId` is the affiliation itself, or the chapter's affiliation. */
export interface MemberUnit {
  level: MemberLevel;
  /** chapters.id for an affiliation, sub_chapters.id for a chapter */
  id: string;
  name: string;
  affiliationId: string;
}


export interface UnitMemberRow {
  id: string;
  level: MemberLevel;
  /** the unit's id (affiliation or chapter) and name */
  unit_id: string;
  unit_name: string;
  /** the affiliation (for a chapter-level row: the chapter's affiliation) */
  chapter_id: string;
  chapter_name: string;
  /** only for chapter-level rows */
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  volunteer_id: string;
  full_name: string;
  volunteer_code: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  member_type: MemberType;
  position: string | null;
  start_date: string | null;
  end_date: string | null;
  status: MemberStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface UnitMemberFilters {
  /** members of this chapter (chapter level) */
  subChapterId?: string | null;
  /** members of this affiliation (affiliation level only) */
  affiliationId?: string | null;
  /** everything under this affiliation: its own members and its chapters' members */
  withinAffiliationId?: string | null;
  volunteerId?: string | null;
  level?: string | null;
  memberType?: string | null;
  status?: string | null;
}

const FROM = `FROM unit_members um
  LEFT JOIN sub_chapters s ON s.id = um.sub_chapter_id
  JOIN chapters c ON c.id = COALESCE(um.chapter_id, s.chapter_id)
  JOIN volunteers v ON v.id = um.volunteer_id`;

/**
 * Readable rows: affiliation members of affiliations the user can see (Chapter Leads can see their affiliation's
 * members), chapter members of chapters the user can see.
 */
function memberScopeSql(user: SessionUser, b: SqlBuilder): string {
  const aff = chapterScopeSql(user, "um.chapter_id", b.p.bind(b));
  const sub = scopeSql(user, "s.chapter_id", "um.sub_chapter_id", b.p.bind(b));
  return `((um.chapter_id IS NOT NULL AND ${aff}) OR (um.sub_chapter_id IS NOT NULL AND ${sub}))`;
}

/** Memberships the user can read. Email, phone and notes are hidden from Viewer / read-only users. */
export async function listUnitMembers(user: SessionUser, f: UnitMemberFilters = {}, client?: Queryable): Promise<UnitMemberRow[]> {
  const b = new SqlBuilder();
  b.where(memberScopeSql(user, b));
  if (f.subChapterId) b.where(`um.sub_chapter_id = ${b.p(f.subChapterId)}`);
  if (f.affiliationId) b.where(`um.chapter_id = ${b.p(f.affiliationId)}`);
  if (f.withinAffiliationId) b.where(`c.id = ${b.p(f.withinAffiliationId)}`);
  if (f.volunteerId) b.where(`um.volunteer_id = ${b.p(f.volunteerId)}`);
  if (f.level === "affiliation") b.where("um.chapter_id IS NOT NULL");
  if (f.level === "chapter") b.where("um.sub_chapter_id IS NOT NULL");
  if (f.memberType) b.where(`um.member_type = ${b.p(f.memberType)}`);
  if (f.status) b.where(`um.status = ${b.p(f.status)}`);
  const contacts = canViewContactDetails(user);
  return query<UnitMemberRow>(
    `SELECT um.id,
            CASE WHEN um.chapter_id IS NOT NULL THEN 'affiliation' ELSE 'chapter' END AS level,
            COALESCE(um.sub_chapter_id, um.chapter_id) AS unit_id, COALESCE(s.name, c.name) AS unit_name,
            c.id AS chapter_id, c.name AS chapter_name, um.sub_chapter_id, s.name AS sub_chapter_name,
            um.volunteer_id, v.full_name, v.volunteer_code,
            ${contacts ? "v.email, v.phone_code, v.phone" : "NULL::text AS email, NULL::text AS phone_code, NULL::text AS phone"},
            um.member_type, um.position, um.start_date, um.end_date, um.status,
            ${user.role === "viewer" ? "NULL::text" : "um.notes"} AS notes, um.created_at, um.updated_at
       ${FROM} ${b.whereSql()}
      ORDER BY c.sort_order, c.name, (um.chapter_id IS NULL), s.name NULLS FIRST,
               array_position(ARRAY['board','executive','non_executive'], um.member_type),
               (um.status = 'active') DESC,
               array_position(ARRAY['chair','vice chair','secretary','treasurer','director','member'], lower(um.position)) NULLS LAST,
               v.full_name, um.start_date DESC NULLS LAST
      LIMIT 20000`,
    b.params,
    client,
  );
}

export interface UnitMemberRecord {
  id: string;
  level: MemberLevel;
  unit_id: string;
  unit_name: string;
  /** the affiliation (own or the chapter's) */
  chapter_id: string;
  sub_chapter_id: string | null;
  volunteer_id: string;
  full_name: string;
  member_type: MemberType;
  position: string | null;
  start_date: string | null;
  end_date: string | null;
  status: MemberStatus;
  notes: string | null;
}

/** One membership (unscoped: check canManageMember / canReadMember). */
export async function getUnitMember(id: string, client?: Queryable): Promise<UnitMemberRecord | null> {
  return queryOne<UnitMemberRecord>(
    `SELECT um.id, CASE WHEN um.chapter_id IS NOT NULL THEN 'affiliation' ELSE 'chapter' END AS level,
            COALESCE(um.sub_chapter_id, um.chapter_id) AS unit_id, COALESCE(s.name, c.name) AS unit_name,
            c.id AS chapter_id, um.sub_chapter_id, um.volunteer_id, v.full_name,
            um.member_type, um.position, um.start_date, um.end_date, um.status, um.notes
       ${FROM} WHERE um.id = $1`,
    [id],
    client,
  );
}

/**
 * Who manages members: affiliation members – administrators and the affiliation's Affiliation Lead (Chapter Leads
 * only view them); chapter members – administrators, the Affiliation Lead and the chapter's Chapter Lead.
 */
export function canManageMembersOf(user: SessionUser, unit: { level: MemberLevel; affiliationId: string; subChapterId: string | null }): boolean {
  return unit.level === "affiliation" ? canManageChapter(user, unit.affiliationId) : canManageUnit(user, unit.affiliationId, unit.subChapterId);
}
export function canManageMember(user: SessionUser, m: Pick<UnitMemberRecord, "level" | "chapter_id" | "sub_chapter_id">): boolean {
  return canManageMembersOf(user, { level: m.level, affiliationId: m.chapter_id, subChapterId: m.sub_chapter_id });
}

/** Audit record type of a membership. */
export const memberEntityType = (level: MemberLevel) => (level === "affiliation" ? "affiliation_member" : "chapter_member");

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Adds a member to an affiliation or a chapter: an existing volunteer in the user's scope, or a new person who is
 * first created as a volunteer (of the chapter, or at affiliation level) with the minimum fields. Checks
 * permissions, the one-active-entry rule, and writes the audit log.
 */
export async function addUnitMember(user: SessionUser, unit: MemberUnit, d: UnitMemberCreateInput): Promise<{ id: string; volunteer_id: string }> {
  const subChapterId = unit.level === "chapter" ? unit.id : null;
  if (!canManageMembersOf(user, { level: unit.level, affiliationId: unit.affiliationId, subChapterId })) {
    throw new ApiError(
      403,
      unit.level === "affiliation" ? "Only administrators and the Affiliation Lead can manage affiliation members." : "You can only manage members of chapters you lead.",
    );
  }
  if (d.status === "former" && !d.end_date) d.end_date = today();
  if (d.status === "active" && d.end_date && d.end_date < today()) {
    throw new ApiError(422, "An active membership cannot have an end date in the past. Choose Former or clear the end date.", { end_date: "In the past" });
  }
  const typeLabel = MEMBER_TYPE_LABELS[d.member_type];

  let existing: { id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null } | null = null;
  if (d.volunteer_id) {
    existing = await queryOne("SELECT id, full_name, chapter_id, sub_chapter_id FROM volunteers WHERE id = $1", [d.volunteer_id]);
    if (!existing || !canReadUnit(user, existing.chapter_id, existing.sub_chapter_id)) {
      throw new ApiError(422, "The selected volunteer was not found in your affiliations or chapters.", { volunteer_id: "Not found" });
    }
  } else if (d.new_person) {
    const dup = (await findDuplicates({ full_name: `${d.new_person.first_name} ${d.new_person.last_name}`, email: d.new_person.email, phone: null, date_of_birth: null })).find(
      (x) => x.reason === "Same email",
    );
    if (dup) {
      throw new ApiError(409, `A volunteer with this email already exists (${dup.volunteer_code} – ${dup.full_name}). Choose them under "Existing volunteer" instead.`, {
        "new_person.email": "Already in use",
      });
    }
  }

  return transaction(async (client) => {
    let volunteerId = existing?.id ?? null;
    let name = existing?.full_name ?? "";
    if (!volunteerId && d.new_person) {
      const p = d.new_person;
      const data = volunteerSchema.parse({
        first_name: p.first_name,
        last_name: p.last_name,
        email: p.email,
        phone_code: p.phone_code,
        phone: p.phone,
        chapter_id: unit.affiliationId,
        sub_chapter_id: subChapterId,
      });
      name = `${p.first_name} ${p.last_name}`;
      const row = await insertVolunteer(client, user, { ...data, full_name: name });
      volunteerId = row.id;
      await audit(
        user,
        {
          action: "create",
          entityType: "volunteer",
          entityId: row.id,
          chapterId: unit.affiliationId,
          subChapterId,
          summary: `Added volunteer ${name} (${row.volunteer_code}) as a new ${typeLabel} member of ${unit.name}`,
        },
        client,
      );
    }
    if (d.status === "active") {
      const unitCol = unit.level === "affiliation" ? "chapter_id" : "sub_chapter_id";
      const dupActive = await queryOne(
        `SELECT 1 FROM unit_members WHERE volunteer_id = $1 AND ${unitCol} = $2 AND member_type = $3 AND status = 'active'`,
        [volunteerId, unit.id, d.member_type],
        client,
      );
      if (dupActive) throw new ApiError(409, `${name} is already an active ${typeLabel} member of ${unit.name}.`, { volunteer_id: "Already a member" });
    }
    const row = await queryOne<{ id: string }>(
      `INSERT INTO unit_members (chapter_id, sub_chapter_id, volunteer_id, member_type, position, start_date, end_date, status, notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING id`,
      [
        unit.level === "affiliation" ? unit.id : null,
        subChapterId,
        volunteerId,
        d.member_type,
        d.position,
        d.start_date,
        d.end_date,
        d.status,
        d.notes,
        user.id,
      ],
      client,
    );
    await audit(
      user,
      {
        action: "create",
        entityType: memberEntityType(unit.level),
        entityId: row!.id,
        chapterId: unit.affiliationId,
        subChapterId,
        summary: `Added ${name} as ${typeLabel} member${d.position ? ` (${d.position})` : ""} of ${unit.name}`,
      },
      client,
    );
    return { id: row!.id, volunteer_id: volunteerId! };
  });
}

/** SQL: number of active members of one type of the unit row (alias s = sub_chapters, or c = chapters). */
export const MEMBER_COUNT_SQL = (type: MemberType, level: MemberLevel = "chapter") =>
  level === "chapter"
    ? `(SELECT count(*) FROM unit_members xum WHERE xum.sub_chapter_id = s.id AND xum.status = 'active' AND xum.member_type = '${type}')::int`
    : `(SELECT count(*) FROM unit_members xum WHERE xum.chapter_id = c.id AND xum.status = 'active' AND xum.member_type = '${type}')::int`;

/** "Board 5 · Executive 8 · Non-Executive 14" */
export function memberCountsLine(c: { board: number; executive: number; non_executive: number }): string {
  return `Board ${c.board} · Executive ${c.executive} · Non-Executive ${c.non_executive}`;
}

/**
 * Where an old /board-members/[id] link should go now that board members live in the Members tab: the membership
 * migration 023 made from that old record, or else (not migrated yet) the affiliation of the old record.
 */
export async function legacyBoardMemberTarget(oldId: string): Promise<{ affiliationId: string; memberId: string | null } | null> {
  try {
    const m = await queryOne<{ id: string; chapter_id: string }>(
      "SELECT id, chapter_id FROM unit_members WHERE legacy_board_member_id = $1", [oldId]);
    if (m) return { affiliationId: m.chapter_id, memberId: m.id };
  } catch {
    // migration 023 not applied yet: no legacy column
  }
  try {
    const b = await queryOne<{ chapter_id: string }>("SELECT chapter_id FROM board_members WHERE id = $1", [oldId]);
    if (b) return { affiliationId: b.chapter_id, memberId: null };
  } catch {
    // board_members already dropped (migration 024)
  }
  return null;
}
