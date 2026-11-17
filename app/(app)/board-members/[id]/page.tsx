import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, CalendarRange, ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getBoardMember } from "@/lib/data/board";
import { recentActivity } from "@/lib/data/analytics";
import { canManageChapter, canViewDob } from "@/lib/permissions";
import { formatDateTime, phoneDisplay } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Avatar, Badge, Card, DetailList, PageHeader } from "@/components/ui";
import { ActivityList } from "@/components/tables";
import { BoardMemberActions, termLabel } from "@/components/board-views";

export async function generateMetadata() {
  return { title: "Board member" };
}

export default async function BoardMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  const m = await getBoardMember(user, id);
  if (!m) notFound();
  const manage = canManageChapter(user, m.chapter_id);
  const showNotes = canViewDob(user);
  const term = termLabel(m);
  const history = await recentActivity(user, { entityType: "board_member", entityId: id, limit: 30 });
  const boardHref = `/chapters/${m.chapter_id}?tab=board`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: m.chapter_name, href: `/chapters/${m.chapter_id}` }, { label: "Board members", href: boardHref }, { label: m.full_name }]}
        title="Board member profile"
        actions={<BoardMemberActions m={m} canManage={manage} redirectTo={boardHref} compact={false} />}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white text-center">
            <div className="h-20 bg-gradient-to-r from-brand-600 to-brand-800" />
            <div className="-mt-14 px-6 pb-6">
              <div className="flex justify-center"><Avatar name={m.full_name} size="lg" className="ring-4 ring-white" /></div>
              <h2 className="mt-4 font-display text-xl font-bold text-slate-900">{m.full_name}</h2>
              <p className="mt-1 font-medium text-brand-700">{m.position}</p>
              <p className="mt-1 text-sm text-slate-500">
                <Link href={`/chapters/${m.chapter_id}`} className="hover:text-brand-700 hover:underline">{m.chapter_name}</Link>
              </p>
              <div className="mt-3">{m.status === "active" ? <Badge tone="green">Current board member</Badge> : <Badge>Former board member</Badge>}</div>
            </div>
            <ul className="space-y-3 border-t border-slate-100 px-6 py-5 text-left text-sm text-slate-700">
              {m.email && <li className="flex items-center gap-3"><Mail className="h-4 w-4 shrink-0 text-slate-400" /><a href={`mailto:${m.email}`} className="truncate text-brand-700 hover:underline">{m.email}</a></li>}
              {m.phone && <li className="flex items-center gap-3"><Phone className="h-4 w-4 shrink-0 text-slate-400" /><a href={`tel:${(m.phone_code ?? "") + m.phone.replace(/[^0-9]/g, "")}`} className="hover:underline">{phoneDisplay(m.phone_code, m.phone)}</a></li>}
              {m.city && <li className="flex items-center gap-3"><MapPin className="h-4 w-4 shrink-0 text-slate-400" />{m.city}</li>}
              {m.linkedin_url && (
                <li className="flex items-center gap-3">
                  <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="truncate text-brand-700 hover:underline">{m.linkedin_url.replace(/^https?:\/\/(www\.)?/, "")}</a>
                </li>
              )}
              {!m.email && !m.phone && !m.city && !m.linkedin_url && <li className="text-slate-400">No contact details recorded.</li>}
            </ul>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Board role">
            <DetailList
              items={[
                { label: "Position", value: m.position },
                { label: "Main chapter", value: <Link href={`/chapters/${m.chapter_id}`} className="text-brand-700 hover:underline">{m.chapter_name}</Link> },
                { label: "Term", value: term ? <span className="inline-flex items-center gap-1.5"><CalendarRange className="h-4 w-4 text-slate-400" />{term}</span> : "—" },
                { label: "Status", value: m.status === "active" ? "Current" : "Former" },
              ]}
            />
          </Card>
          <Card title="Professional profile">
            <DetailList
              items={[
                { label: "Profession / title", value: m.profession ? <span className="inline-flex items-center gap-1.5"><Briefcase className="h-4 w-4 text-slate-400" />{m.profession}</span> : "—" },
                { label: "Organisation", value: m.organization ?? "—" },
                { label: "Areas of expertise", value: m.expertise ?? "—" },
              ]}
            />
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">Biography</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{m.bio ?? "No biography yet."}</p>
            </div>
          </Card>
          {showNotes && m.notes && (
            <Card title="Internal notes">
              <p className="whitespace-pre-wrap text-sm text-slate-700">{m.notes}</p>
            </Card>
          )}
          <Card title="Record history">
            <p className="mb-4 text-xs text-slate-500">Added {formatDateTime(m.created_at)} · last updated {formatDateTime(m.updated_at)}</p>
            <ActivityList items={history} />
          </Card>
        </div>
      </div>
    </>
  );
}
