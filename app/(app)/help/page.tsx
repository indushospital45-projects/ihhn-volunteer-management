import { requireUser } from "@/lib/auth";
import { ROLE_LABELS, ROLES, canManageReference } from "@/lib/permissions";
import { faqsForRole, guidesForRole, HELP_ROLE_MATRIX, HELP_ROLE_ORDER, PERMISSION_LABELS } from "@/lib/help";
import { getSupportContact } from "@/lib/support-contact";
import { strParam } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { HelpBrowser } from "@/components/help-browser";

export const metadata = { title: "Help & user guide" };

export default async function HelpPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  // only the guides (and sections) for what the user's role allows
  const guides = guidesForRole(user.role);
  const topic = strParam(sp.topic);
  const { isDefault, ...contact } = await getSupportContact();
  return (
    <>
      <PageHeader
        title="Help & user guide"
        description={`Step-by-step guides for what you can do as ${ROLE_LABELS[user.role]}. Use the search box, or click ? in the top bar on any page to jump to its guide.`}
      />
      <HelpBrowser
        // a new topic (Help button on another page) opens and scrolls to that guide
        key={topic ?? "all"}
        guides={guides}
        faqs={faqsForRole(user.role)}
        matrix={HELP_ROLE_MATRIX}
        roles={HELP_ROLE_ORDER.filter((r) => ROLES.includes(r)).map((r) => ({ key: r, label: ROLE_LABELS[r] }))}
        permissionLabels={PERMISSION_LABELS}
        myRole={user.role}
        initialTopic={topic && guides.some((g) => g.id === topic) ? topic : null}
        contact={contact}
        contactIsPlaceholder={isDefault}
        canEditContact={canManageReference(user)}
      />
    </>
  );
}
