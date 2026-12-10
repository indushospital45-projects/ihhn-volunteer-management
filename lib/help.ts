// Help & user guide content (the /help page and the "?" Help button in the top bar).
// Plain data, no server code: used by the page (server) and by the top bar (client) for context help.
// Every guide and section can be limited to some roles; a user sees only what their role allows.

import type { Role } from "./permissions";

/** Everyone except Viewer / Read-Only (they can only look). */
const WRITERS: Role[] = ["super_admin", "global_admin", "chapter_lead", "sub_chapter_lead"];
/** Super Admin and Global Administrator. */
const ADMINS: Role[] = ["super_admin", "global_admin"];

export interface HelpSection {
  heading: string;
  /** one or two sentences before the steps */
  intro?: string;
  /** numbered steps, in simple language */
  steps?: string[];
  /** extra tips (bullets) */
  tips?: string[];
  /** only these roles see this section (default: everyone who sees the guide) */
  roles?: Role[];
}

export interface HelpGuide {
  /** anchor on the Help page: /help#volunteers, and ?topic=volunteers */
  id: string;
  title: string;
  /** one line under the title */
  summary: string;
  /** the page the guide is about (link "Open …") */
  href?: string;
  /** lucide icon name, mapped on the Help page */
  icon: "rocket" | "landmark" | "users" | "calendar" | "sparkles" | "clipboard" | "crown" | "chart" | "sheet" | "shield" | "settings";
  /** only these roles see the guide (default: everyone) */
  roles?: Role[];
  sections: HelpSection[];
}

export const HELP_GUIDES: HelpGuide[] = [
  {
    id: "getting-started",
    title: "Getting started",
    summary: "Signing in, changing your password, the dashboard and filters.",
    href: "/dashboard",
    icon: "rocket",
    sections: [
      {
        heading: "Signing in",
        steps: [
          "Open the system's web address and enter the email address and password an administrator gave you.",
          "The first time you sign in, you are asked to choose your own password. Pick one you do not use anywhere else.",
          "To sign out, click your name in the top-right corner and choose Sign out.",
        ],
        tips: ["Forgot your password? Ask an administrator to reset it; you will get a new temporary password."],
      },
      {
        heading: "Changing your password",
        steps: [
          "Click your name in the top-right corner and choose Profile & password (or open Settings).",
          "Under Change password, enter your current password and the new one twice.",
          "Click Save. You stay signed in.",
        ],
      },
      {
        heading: "What you can see",
        intro:
          "What you see depends on your role. Administrators see every affiliation. Affiliation Leads see their own affiliation and all its chapters. Chapter Leads see their own chapter. Viewers can look but not change anything.",
      },
      {
        heading: "The dashboard",
        steps: [
          "The Dashboard opens after you sign in. The cards at the top show totals: volunteers, affiliations, chapters, tasks and more.",
          "The charts below show volunteers by category, support area, hours per week, format, age and more.",
          "Use the filters at the top of the dashboard to look at one affiliation, one chapter or one status. The numbers and charts update straight away.",
          "Click a bar in a chart to open the matching list of volunteers.",
        ],
      },
      {
        heading: "Filters, search and lists",
        steps: [
          "Most lists have a filter bar at the top. Choose values from the drop-downs; the list updates at once.",
          "Some filters let you pick several values (for example Categories or Support areas). The list then shows records that match any of them.",
          "Click Clear (the ✕) to remove all filters.",
          "The search box in the top bar finds volunteers, affiliations, chapters and tasks by name, email or ID. Press Enter to open the first result.",
          "Click a column heading to sort the list by that column; click it again to reverse the order.",
        ],
      },
      {
        heading: "Getting help",
        steps: [
          "Click the ? button in the top bar on any page to open the guide for that page.",
          "Look for the small ⓘ next to some fields: hover over it (or Tab to it) to see what the field means.",
          "Still stuck? Use the Contact support box on this page.",
        ],
      },
    ],
  },
  {
    id: "affiliations",
    title: "Affiliations & Chapters",
    summary: "Affiliations, their chapters, and Board / Executive / Non-Executive members.",
    href: "/chapters",
    icon: "landmark",
    sections: [
      {
        heading: "How the organisation is set up",
        intro:
          "An Affiliation is a country-level organisation (for example IHHN USA). Each affiliation can have Chapters (for example a city chapter such as Houston). Volunteers, events and tasks belong to an affiliation and, optionally, to one of its chapters.",
      },
      {
        heading: "Adding an affiliation",
        roles: ADMINS,
        steps: [
          "Open Affiliations in the menu and click Add affiliation.",
          "Enter the name and any details you have (country, region, email, WhatsApp group link).",
          "Click Save. You can now add chapters to it.",
        ],
      },
      {
        heading: "Adding a chapter",
        roles: ["super_admin", "global_admin", "chapter_lead"],
        steps: [
          "Open Chapters in the menu (or open an affiliation) and click Add chapter.",
          "Choose the affiliation it belongs to and enter the chapter name and city.",
          "Click Save.",
        ],
        tips: ["Affiliation Leads can add chapters to their own affiliation only."],
      },
      {
        heading: "Board, Executive and Non-Executive members",
        roles: WRITERS,
        intro:
          "Each affiliation and chapter has a Members tab. A member is a volunteer with a member type: Board (the governing board), Executive (office holders who run it day to day) or Non-Executive (other members).",
        steps: [
          "Open the affiliation or chapter and go to the Members tab.",
          "Click Add member, choose the volunteer and the member type, and enter their position (for example Treasurer).",
          "Add start and end dates if you know them, then click Save.",
          "When someone steps down, edit the member and mark them as former. Their history is kept.",
        ],
      },
      {
        heading: "Viewing members",
        roles: ["viewer"],
        intro: "Open an affiliation or chapter and go to the Members tab to see its Board, Executive and Non-Executive members.",
      },
      {
        heading: "Deactivating",
        roles: WRITERS,
        intro:
          "An affiliation or chapter that is no longer active can be deactivated. Its records are kept for history. Deleting is only possible when nothing is linked to it.",
      },
    ],
  },
  {
    id: "volunteers",
    title: "Volunteers",
    summary: "Adding a volunteer, categories, support areas, events, rating, filters and export.",
    href: "/volunteers",
    icon: "users",
    sections: [
      {
        heading: "Adding a volunteer",
        roles: WRITERS,
        steps: [
          "Open Volunteers and click Add volunteer.",
          "Fill in the sections from top to bottom. Fields marked * are required. The Quick Summary on the right shows how many required fields are still empty.",
          "Under Charity & Chapter Assignment, choose the affiliation and (if needed) the chapter. Chapter Leads must choose their chapter.",
          "Click Add volunteer. If the email, phone or name and date of birth match someone already in the system, you are warned about a possible duplicate. Open the link to check. If it really is a different person, tick “This is a different person – save anyway”.",
        ],
        tips: ["The volunteer gets an ID such as VOL-00123 automatically."],
      },
      {
        heading: "Volunteer categories",
        roles: WRITERS,
        steps: [
          "At the top of the form, tick one or more categories that describe how the volunteer would like to contribute (for example Event Management or Healthcare Professionals).",
          "At least one category is required. The counter shows how many are selected; Clear unticks them all.",
        ],
      },
      {
        heading: "Support areas",
        roles: WRITERS,
        steps: [
          "Under Volunteer Groups, “Which area would you like to support?”, tick every area the volunteer would like to help with. At least one is required.",
          "If you tick Other, a box appears: describe the area in a few words. It is required when Other is ticked.",
        ],
        tips: ["Administrators manage the list of areas in Settings → Support areas."],
      },
      {
        heading: "Events volunteered at",
        roles: WRITERS,
        steps: [
          "Under Events, start typing an event name, date or chapter and pick the event.",
          "Optionally type the volunteer's role at the event, for example Ticket desk or Stage.",
          "Add as many events as needed. You can also add volunteers from the event's own page.",
        ],
      },
      {
        heading: "Rating a volunteer",
        roles: WRITERS,
        intro:
          "Ratings are internal 1–5 star scores. They are never shown to Viewers. Each rating is kept in the history; the newest one is shown on the profile.",
        steps: [
          "At the bottom of the Add or Edit form, in the Rating card, click a star (or use the arrow keys and press Enter). It says “Not rated” until you choose.",
          "Optionally add a comment and choose the event the rating is for (from the events you chose above).",
          "Click Clear to remove the stars if you change your mind. The rating is optional.",
          "The rating is saved together with the volunteer. You can also rate later from the volunteer's profile (Rate volunteer).",
        ],
        tips: ["Administrators can rate anyone, Affiliation Leads volunteers in their affiliation, Chapter Leads volunteers in their chapter. Nobody can rate their own volunteer record."],
      },
      {
        heading: "Editing, deactivating and incomplete profiles",
        roles: WRITERS,
        steps: [
          "Open the volunteer and click Edit. Change what you need and click Save changes.",
          "A yellow “Profile incomplete” box lists required fields that are still empty (often older records). You can save anyway, except that at least one category and one support area are needed.",
          "To stop working with a volunteer, click Deactivate. Their history is kept and they are removed from open tasks. Active management roles must be ended first.",
        ],
      },
      {
        heading: "Finding volunteers (filters)",
        steps: [
          "Use the filter bar on the Volunteers page: affiliation, chapter, status, categories, support areas, hours, format, country, event, program, rating and more.",
          "Categories and Support areas accept several values: the list shows volunteers who chose any of them.",
          "Tick “Profile incomplete” to find records that still need required information.",
          "Switch between list and grid view with the buttons above the list.",
        ],
      },
      {
        heading: "Exporting the list",
        steps: [
          "Set the filters you want, then click Export and choose Excel or CSV.",
          "The file contains exactly the volunteers in your filtered list. Categories, support areas and events are listed comma-separated.",
        ],
        tips: ["Viewers' exports never include ratings, dates of birth or administrative notes."],
      },
    ],
  },
  {
    id: "events",
    title: "Events",
    summary: "Creating events, ticket categories, sponsors and totals.",
    href: "/events",
    icon: "calendar",
    sections: [
      {
        heading: "Adding an event",
        roles: WRITERS,
        steps: [
          "Open Events and click Add event.",
          "Choose the chapter, enter the event name, date, venue and capacity.",
          "Add the ticket categories and sponsors (see below) and click Save.",
        ],
      },
      {
        heading: "Ticket categories",
        roles: WRITERS,
        intro: "Each event can have several ticket categories, for example Adult, Child or VIP table.",
        steps: [
          "In the Tickets section, click Add ticket category.",
          "Enter the name, the price, how many tickets are available and how many were sold.",
          "Repeat for each category. Remove a row with the bin icon.",
        ],
      },
      {
        heading: "Sponsors",
        roles: WRITERS,
        intro: "Each sponsor is one row in the Sponsors table: Sponsor Category, Sponsor Name and Amount.",
        steps: [
          "In the Sponsors section, click Add sponsor.",
          "Choose a category from the suggestions (Title Sponsor, Platinum, Gold, Silver, Bronze, In-kind, Other) or type your own.",
          "Enter the sponsor's name and the amount in the event's currency. The amount can be left empty for In-kind sponsors.",
          "Remove a sponsor with the bin icon. The same sponsor cannot be listed twice on one event.",
        ],
        tips: ["The event page groups sponsors by category, with a subtotal per category and the Total sponsorship."],
      },
      {
        heading: "Totals",
        intro:
          "Tickets available, tickets sold and the amount received from tickets are calculated automatically from the ticket categories (price × tickets sold). Total sponsorship is the sum of the sponsor amounts. You do not type the totals yourself.",
        tips: ["If the number attended is higher than the venue capacity, the system asks you to confirm and add a reason in the admin notes."],
      },
      {
        heading: "Volunteers at an event",
        steps: [
          "Open the event and go to its Volunteers tab to see who helped.",
          "Leads can add volunteers there (with an optional role) and give a quick star rating for this event.",
        ],
      },
    ],
  },
  {
    id: "programs",
    title: "Programs",
    summary: "Duration, work areas, assigning volunteers to work areas, and plans.",
    href: "/programs",
    icon: "sparkles",
    sections: [
      {
        heading: "Creating a program",
        roles: ADMINS,
        steps: [
          "Open Programs and click New program.",
          "Enter the name, status and start date.",
          "Choose the Program Duration: how many months it runs from the start date. The plan shows one column per month.",
          "Tick the work areas the program uses, then click Save.",
        ],
        tips: ["Shortening the duration later removes the months past the new end, and the plan activities in them. You are warned first."],
      },
      {
        heading: "Work areas",
        intro:
          "Work areas are the teams of a program, for example Tickets, Food or Audio & sound. Administrators manage the list in Settings → Work areas. Every program also has a General work area.",
      },
      {
        heading: "Assigning volunteers to work areas",
        roles: WRITERS,
        steps: [
          "Open the program and go to Team & work areas, then click Edit team.",
          "For each work area, search for volunteers and add them. A volunteer can be in several work areas.",
          "Mark one volunteer as area lead if someone leads that work area.",
          "Click Save. Leads can only add volunteers from their own affiliation or chapter.",
        ],
      },
      {
        heading: "Program plans",
        steps: [
          "Open the program and go to the Plan tab. Each month of the program has its activities.",
          "Leads and administrators click Add activity, choose the month, the work area (optional) and the status, and save.",
          "Update an activity's status as work progresses (Not started, In progress, Completed or Skipped). Activities planned for this month appear in the bell alerts.",
        ],
      },
    ],
  },
  {
    id: "tasks",
    title: "Tasks & Activities",
    summary: "Creating tasks, assigning volunteers and tracking progress.",
    href: "/tasks",
    icon: "clipboard",
    sections: [
      {
        heading: "Creating a task",
        roles: WRITERS,
        steps: [
          "Open Tasks & Activities and click New task.",
          "Enter a title, choose the affiliation or chapter, the priority (Low to Urgent) and the due date.",
          "Choose the volunteers who will do it, then click Save.",
        ],
      },
      {
        heading: "Tracking progress",
        steps: [
          "Each task has a status: To Do, In Progress, Blocked, Completed or Cancelled.",
          "Open a task to add an update (a short note on progress). Updates are listed with their date and author.",
          "The bell in the top bar shows tasks that are overdue or due this week.",
        ],
      },
    ],
  },
  {
    id: "management",
    title: "Management roles",
    summary: "Who leads each affiliation and chapter.",
    href: "/management",
    icon: "crown",
    sections: [
      {
        heading: "What management roles are",
        intro:
          "Management roles record which volunteer holds which position, for example Affiliation Lead or Chapter Coordinator. Some roles allow only one active holder per affiliation or chapter.",
      },
      {
        heading: "Assigning a role",
        roles: WRITERS,
        steps: [
          "Open Management and click Assign management role.",
          "Choose the volunteer, the role and the affiliation or chapter, and the start date.",
          "Click Save. If the role already has its maximum number of active holders, end the current holder's role first.",
        ],
      },
      {
        heading: "Ending a role",
        roles: WRITERS,
        steps: ["Open the management record and click End role. Enter the end date. The record is kept as history."],
        tips: ["A volunteer with an active role cannot be deactivated or moved to another unit until the role is ended."],
      },
      {
        heading: "Role types",
        roles: ADMINS,
        intro: "Administrators manage the list of role types in Settings → Management roles (name, affiliation or chapter level, maximum active holders).",
      },
    ],
  },
  {
    id: "reports",
    title: "Reports & Analytics",
    summary: "Charts and breakdowns of your volunteers and activities.",
    href: "/reports",
    icon: "chart",
    sections: [
      {
        heading: "Using reports",
        steps: [
          "Open Reports & Analytics. Choose an affiliation, chapter or status at the top to narrow the reports.",
          "Charts show volunteers by category, support area (a volunteer who chose several areas is counted in each), hours, format, age group and rating.",
          "Click a bar to open the matching volunteers in the Volunteers list, where you can export them.",
        ],
        tips: ["Ratings and top-rated volunteers are not shown to Viewers."],
      },
    ],
  },
  {
    id: "import-export",
    title: "Import / Export",
    summary: "Bringing in data from Excel or CSV safely, and exporting lists.",
    href: "/import-export",
    icon: "sheet",
    sections: [
      {
        heading: "Importing (validate first!)",
        roles: WRITERS,
        steps: [
          "Open Import / Export and choose what to import (for example Volunteers).",
          "Choose your Excel or CSV file. The file is read in your browser.",
          "Pick the worksheet and check the column matching: each column in your file is matched to a field. Fix any that are wrong.",
          "Choose the import behaviour: Create new only, Update existing only, or Create and update.",
          "Click Validate (no changes saved). Read the result: how many rows will be created, updated or skipped, and any errors or warnings per row.",
          "Fix the problems in your file and validate again until you are happy. Then click Import.",
        ],
        tips: [
          "Several categories or support areas go in one cell, separated by commas, e.g. “Event Organization, Youth Leadership”. Names are matched without caring about capital letters. Unknown support areas are saved as Other with the text kept.",
          "Existing volunteers are matched by Volunteer ID first, then by email.",
          "In Update mode, empty cells do not erase existing values.",
        ],
      },
      {
        heading: "Exporting",
        steps: [
          "On most list pages (Volunteers, Affiliations, Events …) set the filters and click Export.",
          "Or open Import / Export, choose what to export and the format (Excel or CSV).",
        ],
      },
    ],
  },
  {
    id: "users",
    title: "Users & roles",
    summary: "Creating accounts, roles and access, and resetting passwords.",
    href: "/users",
    icon: "shield",
    roles: ADMINS,
    sections: [
      {
        heading: "Adding a user",
        steps: [
          "Open User Management and click Add user.",
          "Enter the name and email, choose the role, and for leads and scoped viewers choose their affiliation(s) or chapter(s).",
          "Click Save. Copy the temporary password shown and send it to the user safely. They must change it when they first sign in.",
        ],
      },
      {
        heading: "Roles",
        intro:
          "Super Admin and Global Administrator manage everything. Affiliation Leads manage their affiliation and its chapters. Chapter Leads manage their chapter. Viewers can only look (optionally limited to some affiliations or chapters). See “Who can do what” below.",
      },
      {
        heading: "Resetting a password",
        steps: [
          "Open User Management and find the user.",
          "Click Reset password and confirm.",
          "Copy the new temporary password and send it to the user. They choose a new password when they sign in.",
        ],
      },
      {
        heading: "Deactivating a user",
        steps: ["Edit the user and set them to inactive. They can no longer sign in; their history is kept."],
      },
    ],
  },
  {
    id: "settings",
    title: "Settings",
    summary: "Your password, and organisation-wide lists for administrators.",
    href: "/settings",
    icon: "settings",
    sections: [
      {
        heading: "Your profile and password",
        steps: ["Open Settings → Profile & password to see your role and change your password."],
      },
      {
        heading: "Organisation settings",
        roles: ADMINS,
        steps: [
          "Branding: upload the organisation logo.",
          "Age groups: the age bands used in the analytics.",
          "Management roles, Work areas, Volunteer categories and Support areas: add, rename, reorder (arrows) and deactivate options. A deactivated option stays on existing records but cannot be newly chosen. Options in use cannot be deleted.",
          "Help & support: the name and email shown in the Contact support box on the Help page.",
          "Audit log: who changed what and when.",
        ],
      },
    ],
  },
];

export interface HelpFaq {
  q: string;
  a: string;
  /** guide it belongs to (search and context) */
  topic: string;
  roles?: Role[];
}

export const HELP_FAQS: HelpFaq[] = [
  {
    q: "Why can't I see another chapter?",
    a: "You only see the affiliations and chapters your role covers. Affiliation Leads see their affiliation and its chapters; Chapter Leads see only their chapter; some Viewers are limited too. If you need more access, ask an administrator to change your scope in User Management.",
    topic: "getting-started",
  },
  {
    q: "How do I fix a wrong import?",
    a: "Correct the rows in your file, keep the Volunteer ID (or email) column, and import again with “Update existing only”. Always click Validate first to see what will change. Volunteers created by mistake can be deactivated (or deleted if nothing is linked to them). Every import is listed in the audit log.",
    topic: "import-export",
    roles: WRITERS,
  },
  {
    q: "How do I reset a user's password?",
    a: "Administrators: open User Management, find the user, click Reset password and send them the temporary password. Everyone else: ask an administrator.",
    topic: "users",
  },
  {
    q: "I forgot my password. What do I do?",
    a: "Ask an administrator (see Contact support below) to reset it. You will receive a temporary password and choose a new one when you sign in.",
    topic: "getting-started",
  },
  {
    q: "Why is a volunteer marked “Profile incomplete”?",
    a: "Some required fields are empty, often on older or imported records. Open the volunteer and click Edit (or Complete profile); the yellow box lists what is missing.",
    topic: "volunteers",
  },
  {
    q: "Can a volunteer choose more than one support area?",
    a: "Yes. Tick every area they would like to help with. If Other is ticked, describe the area in the box that appears.",
    topic: "volunteers",
  },
  {
    q: "Who can see ratings?",
    a: "Administrators, Affiliation Leads and Chapter Leads (for volunteers in their scope). Viewers never see ratings, on screen or in exports.",
    topic: "volunteers",
  },
  {
    q: "Why can't I deactivate a volunteer?",
    a: "A volunteer who still holds an active management role cannot be deactivated. End the role under Management first.",
    topic: "volunteers",
    roles: WRITERS,
  },
  {
    q: "Why can't I delete a support area, category or work area?",
    a: "Options that are in use cannot be deleted, so no record loses its answer. Deactivate the option instead: it stays on existing records but cannot be newly chosen.",
    topic: "settings",
    roles: ADMINS,
  },
  {
    q: "Why can't I change anything?",
    a: "You have the Viewer / Read-Only role. You can look at records and export lists. Ask an administrator if you need to make changes.",
    topic: "getting-started",
    roles: ["viewer"],
  },
];

/** "Who can do what": one row per task, one cell per role. */
export type Permission = "yes" | "own" | "view" | "no";
export const PERMISSION_LABELS: Record<Permission, string> = {
  yes: "Yes",
  own: "In own scope",
  view: "View only",
  no: "No",
};

export const HELP_ROLE_ORDER: Role[] = ["super_admin", "global_admin", "chapter_lead", "sub_chapter_lead", "viewer"];

export const HELP_ROLE_MATRIX: { task: string; can: Record<Role, Permission> }[] = [
  { task: "See the dashboard and reports", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Add and edit affiliations", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "no", sub_chapter_lead: "no", viewer: "no" } },
  { task: "Add chapters", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "no", viewer: "no" } },
  { task: "Manage Board / Executive / Non-Executive members", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Add, edit and deactivate volunteers", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Rate volunteers and see ratings", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "no" } },
  { task: "Add and edit events", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Create programs, set work areas and duration", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "no", sub_chapter_lead: "no", viewer: "no" } },
  { task: "Assign volunteers to program work areas", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Create and update tasks", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Assign management roles", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "view" } },
  { task: "Import volunteers", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "no" } },
  { task: "Export lists", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "own", sub_chapter_lead: "own", viewer: "own" } },
  { task: "Manage users and reset passwords", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "no", sub_chapter_lead: "no", viewer: "no" } },
  { task: "Change organisation settings", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "no", sub_chapter_lead: "no", viewer: "no" } },
  { task: "Change own password", can: { super_admin: "yes", global_admin: "yes", chapter_lead: "yes", sub_chapter_lead: "yes", viewer: "yes" } },
];

const allowed = (roles: Role[] | undefined, role: Role) => !roles || roles.includes(role);

/** The guides (and their sections) a user with this role may see. */
export function guidesForRole(role: Role): HelpGuide[] {
  return HELP_GUIDES.filter((g) => allowed(g.roles, role))
    .map((g) => ({ ...g, sections: g.sections.filter((s) => allowed(s.roles, role)) }))
    .filter((g) => g.sections.length > 0);
}

export function faqsForRole(role: Role): HelpFaq[] {
  return HELP_FAQS.filter((f) => allowed(f.roles, role));
}

export { helpTopicForPath } from "./help-topics";
