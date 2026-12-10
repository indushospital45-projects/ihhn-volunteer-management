// Page bodies of "Add member" / "Edit member", shared by affiliations (/chapters/[id]/members/…) and chapters
// (/sub-chapters/[id]/members/…). Server components.
import { notFound, redirect } from "next/navigation";
import type { SessionUser } from "@/lib/permissions";
import { getChapter, getSubChapter } from "@/lib/data/units";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canManageMember, canManageMembersOf, getUnitMember } from "@/lib/data/unit-members";
import { MEMBER_TYPE_LABELS, MEMBER_TYPE_TITLES, unitPath, type MemberLevel, type MemberType } from "@/lib/constants";
import { Badge, PageHeader } from "./ui";
import { UnitMemberForm } from "./forms/unit-member-form";

async function loadUnit(user: SessionUser, level: MemberLevel, id: string) {
  if (level === "affiliation") {
    const a = await getChapter(user, id);
    return a ? { level, id, name: a.name, affiliationId: a.id, subChapterId: null, parent: null as string | null } : null;
  }
  const s = await getSubChapter(user, id);
  return s ? { level, id, name: s.name, affiliationId: s.chapter_id, subChapterId: s.id, parent: s.chapter_name } : null;
}

const crumbs = (level: MemberLevel, id: string, name: string) => [
  level === "affiliation" ? { label: "Affiliations", href: "/chapters" } : { label: "Chapters", href: "/sub-chapters" },
  { label: name, href: unitPath(level, id) },
  { label: "Members", href: `${unitPath(level, id)}?tab=members` },
];

export async function NewMemberPage({ user, level, unitId, type, returnTo }: { user: SessionUser; level: MemberLevel; unitId: string; type: MemberType; returnTo: string | null }) {
  const unit = await loadUnit(user, level, unitId);
  if (!unit) notFound();
  if (!canManageMembersOf(user, unit)) redirect(`${unitPath(level, unitId)}?tab=members`);
  // every active volunteer the user can see; the form starts with the unit's own volunteers
  const volunteers = await volunteerOptions(user);
  return (
    <>
      <PageHeader
        breadcrumbs={[...crumbs(level, unitId, unit.name), { label: "Add" }]}
        title={`Add to ${MEMBER_TYPE_TITLES[type]}`}
        description={unit.parent ? `${unit.name} · ${unit.parent}` : `${unit.name} (affiliation)`}
      />
      <UnitMemberForm
        unit={{ level, id: unitId, name: unit.name }}
        volunteers={volunteers.map((v) => ({ id: v.id, full_name: v.full_name, volunteer_code: v.volunteer_code, chapter_id: v.chapter_id, sub_chapter_id: v.sub_chapter_id, unit: v.unit }))}
        defaultType={type}
        returnTo={returnTo}
      />
    </>
  );
}

export async function EditMemberPage({ user, level, unitId, memberId, returnTo }: { user: SessionUser; level: MemberLevel; unitId: string; memberId: string; returnTo: string | null }) {
  const m = await getUnitMember(memberId);
  if (!m || m.level !== level || m.unit_id !== unitId) notFound();
  if (!canManageMember(user, m)) redirect(`${unitPath(level, unitId)}?tab=members`);
  return (
    <>
      <PageHeader
        breadcrumbs={[...crumbs(level, unitId, m.unit_name), { label: m.full_name }, { label: "Edit" }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            Edit {m.full_name} <Badge tone="blue">{MEMBER_TYPE_LABELS[m.member_type]}</Badge>
            {m.status === "former" && <Badge>Former</Badge>}
          </span>
        }
        description={m.unit_name}
      />
      <UnitMemberForm unit={{ level, id: unitId, name: m.unit_name }} volunteers={[]} initial={m} returnTo={returnTo} />
    </>
  );
}
