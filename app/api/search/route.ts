import { route } from "@/lib/api";
import { query, SqlBuilder } from "@/lib/db";
import { chapterScopeSql, scopeSql, subChapterScopeSql } from "@/lib/permissions";

export const GET = route(async ({ req, user }) => {
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
  if (q.length < 2) return { results: [] };
  const like = `%${q}%`;

  const vb = new SqlBuilder();
  const vl = vb.p(like);
  vb.where(`(v.full_name ILIKE ${vl} OR v.email ILIKE ${vl} OR v.volunteer_code ILIKE ${vl})`);
  vb.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", vb.p.bind(vb)));
  const volunteers = await query<{ id: string; title: string; subtitle: string }>(
    `SELECT v.id, v.full_name AS title, v.volunteer_code || ' · ' || c.name || COALESCE(' / ' || s.name, '') AS subtitle
       FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
       ${vb.whereSql()} ORDER BY v.full_name LIMIT 8`,
    vb.params,
  );

  const cb = new SqlBuilder();
  cb.where(`c.name ILIKE ${cb.p(like)}`);
  cb.where(chapterScopeSql(user, "c.id", cb.p.bind(cb)));
  const chapters = await query<{ id: string; title: string; subtitle: string }>(
    `SELECT c.id, c.name AS title,
            (SELECT count(*) FROM sub_chapters s WHERE s.chapter_id = c.id AND s.is_active) || ' sub-chapter(s)' AS subtitle
       FROM chapters c ${cb.whereSql()} ORDER BY c.sort_order, c.name LIMIT 5`,
    cb.params,
  );

  const sb = new SqlBuilder();
  const sl = sb.p(like);
  sb.where(`(s.name ILIKE ${sl} OR s.city ILIKE ${sl})`);
  sb.where(subChapterScopeSql(user, "s.id", "s.chapter_id", sb.p.bind(sb)));
  const subs = await query<{ id: string; title: string; subtitle: string }>(
    `SELECT s.id, s.name AS title, c.name AS subtitle FROM sub_chapters s JOIN chapters c ON c.id = s.chapter_id ${sb.whereSql()} ORDER BY s.name LIMIT 5`,
    sb.params,
  );

  const tb = new SqlBuilder();
  tb.where(`t.title ILIKE ${tb.p(like)}`);
  tb.where(scopeSql(user, "t.chapter_id", "t.sub_chapter_id", tb.p.bind(tb)));
  const tasks = await query<{ id: string; title: string; subtitle: string }>(
    `SELECT t.id, t.title, c.name || ' · ' || t.status AS subtitle FROM tasks t JOIN chapters c ON c.id = t.chapter_id ${tb.whereSql()} ORDER BY t.updated_at DESC LIMIT 5`,
    tb.params,
  );

  const programs = await query<{ id: string; title: string; subtitle: string }>(
    "SELECT id, name AS title, status AS subtitle FROM programs WHERE name ILIKE $1 AND NOT is_archived ORDER BY name LIMIT 5",
    [like],
  );

  return {
    results: [
      ...volunteers.map((r) => ({ type: "Volunteer", ...r, href: `/volunteers/${r.id}` })),
      ...chapters.map((r) => ({ type: "Chapter", ...r, href: `/chapters/${r.id}` })),
      ...subs.map((r) => ({ type: "Sub-chapter", ...r, href: `/sub-chapters/${r.id}` })),
      ...tasks.map((r) => ({ type: "Task", ...r, href: `/tasks/${r.id}` })),
      ...programs.map((r) => ({ type: "Program", ...r, href: `/programs/${r.id}` })),
    ],
  };
});
