// Import targets and column-name synonyms (shared by client and server).

export const IMPORT_ENTITIES = ["volunteers", "chapters", "sub_chapters", "leadership"] as const;
export type ImportEntity = (typeof IMPORT_ENTITIES)[number];
export type ImportMode = "create" | "update" | "upsert";

export interface ImportField {
  key: string;
  label: string;
  required?: boolean;
  /** lower-case header names that auto-map to this field */
  synonyms: string[];
  help?: string;
}

export const IMPORT_ENTITY_LABELS: Record<ImportEntity, string> = {
  volunteers: "Volunteers (incl. affiliation & chapter leads)",
  chapters: "Affiliations",
  sub_chapters: "Chapters",
  leadership: "Management roles",
};

// Column headers: "Affiliation" (formerly "Main Charity", before that "Main chapter") and "Chapter" (the former sub-chapter).
// A bare "Chapter" header therefore maps to the chapter (so exported files re-import correctly);
// old headers such as "Main Charity", "Main chapter" and "Sub-chapter" still auto-map.
export const IMPORT_FIELDS: Record<ImportEntity, ImportField[]> = {
  volunteers: [
    { key: "volunteer_code", label: "Volunteer ID", synonyms: ["volunteer id", "volunteer code", "id", "vol id"], help: "Used to match existing records in update mode" },
    { key: "first_name", label: "First name", synonyms: ["first name", "firstname", "given name", "first"], help: "Map First name + Last name, or Full name" },
    { key: "last_name", label: "Last name", synonyms: ["last name", "lastname", "surname", "family name", "last"] },
    { key: "full_name", label: "Full name", synonyms: ["full name", "name", "volunteer name", "lead – full name", "lead - full name", "chapter lead – full name", "sub-chapter lead – full name", "member name"], help: "Split automatically: the last word becomes the last name" },
    { key: "email", label: "Email", synonyms: ["email", "email address", "e-mail"] },
    { key: "phone_code", label: "Dialing code", synonyms: ["dialing code", "country code", "phone code"] },
    { key: "phone", label: "Phone number", synonyms: ["phone", "phone number", "phone / whatsapp", "phone/whatsapp", "mobile", "whatsapp", "contact"] },
    { key: "chapter", label: "Affiliation", required: true, synonyms: ["affiliation", "affiliation name", "main charity", "main charity name", "charity", "main chapter"] },
    { key: "sub_chapter", label: "Chapter", synonyms: ["chapter", "chapter name", "chapter (city)", "sub-chapter", "sub chapter", "sub-chapter name", "sub-chapter (city)", "subchapter"] },
    { key: "country", label: "Country", synonyms: ["country", "country of residence"] },
    { key: "city", label: "City", synonyms: ["city", "city of residence", "location"] },
    { key: "province", label: "Province", synonyms: ["province", "state", "province / state", "state / province"] },
    {
      key: "categories",
      label: "Categories (comma separated)",
      synonyms: ["categories", "category", "volunteer categories", "volunteer category"],
      help: "Volunteer category names from Settings → Volunteer categories (any case), e.g. Fundraising & Donor Relations, Marketing & Communications. Unknown or deactivated names give a warning; existing categories are kept",
    },
    { key: "support_area", label: "Support areas", synonyms: ["support area", "support areas", "which area would you like to support?", "which area would you like to support", "volunteer group", "volunteer groups", "area of support"], help: "One or more option names from Settings → Support areas, separated by commas (any case), e.g. Event Organization, Youth Leadership. Unknown names are saved as Other with the text kept; when filled in, it replaces the volunteer's support areas" },
    { key: "support_area_other", label: "Support area (other)", synonyms: ["support area (other)", "other support area", "other area", "if other, please specify"] },
    { key: "profession", label: "Current occupation or area of study", synonyms: ["current occupation or area of study", "profession", "occupation", "profession / occupation", "area of study"] },
    { key: "skills", label: "Skills, experience, or areas of expertise", synonyms: ["skills, experience, or areas of expertise", "skills", "key skills", "expertise", "experience"] },
    { key: "hours_per_week", label: "Hours per week", synonyms: ["hours per week", "hours available per week", "volunteer interests", "availability", "hours"], help: "1–2, 3–5, 6–10 or 10+ Hours" },
    { key: "volunteer_format", label: "Preferred volunteer format", synonyms: ["preferred volunteer format", "volunteer format", "format"], help: "Virtual, In Person or Hybrid" },
    { key: "designation", label: "Designation / role", synonyms: ["designation", "role", "designation / title in team", "title"] },
    { key: "date_of_birth", label: "Date of birth", synonyms: ["date of birth", "dob", "birth date"] },
    { key: "start_date", label: "Volunteer since", synonyms: ["start date", "joining date", "associated since", "associated since (year)", "volunteer since"], help: "A date, or a year such as 2019" },
    { key: "status", label: "Status", synonyms: ["status", "volunteer status"], help: "Active, Inactive or On Leave" },
    { key: "onboarding_status", label: "SOP / onboarding status", synonyms: ["sop / onboarding status", "onboarding status", "onboarding", "sop status"] },
    { key: "current_responsibilities", label: "Current responsibilities", synonyms: ["current activity / task", "current responsibilities", "what they are currently doing", "current task"] },
    { key: "programs", label: "Programs (comma separated)", synonyms: ["programs", "program", "associated ihhn program", "associated ihhn program(s)"], help: "Must match existing program names; adds the volunteer to those programs in their \"General\" work area (existing assignments are kept)" },
    {
      key: "events",
      label: "Events (comma separated)",
      synonyms: ["events", "event", "events volunteered at", "events attended", "event names"],
      help: "Event names of the row's Chapter (any case), e.g. Annual Gala, Spring Fun Run. Add the date as \"Annual Gala (2026-03-12)\" when a name is used more than once. Unknown names give a warning; existing tags are kept",
    },
    { key: "notes", label: "Notes", synonyms: ["notes", "remarks", "comments", "association with ihhn (role / program)"] },
    { key: "leadership_role", label: "Management role", synonyms: ["management role", "management position", "leadership role", "lead type", "leadership position"], help: "e.g. Affiliation Lead or Chapter Lead (older role names from earlier exports also work) – creates an active management role" },
  ],
  chapters: [
    { key: "name", label: "Affiliation name", required: true, synonyms: ["affiliation", "affiliation name", "main charity", "main charity name", "charity", "main chapter", "name"] },
    { key: "email", label: "Email", synonyms: ["email", "charity email", "chapter email"] },
    { key: "phone", label: "Phone", synonyms: ["phone", "phone / whatsapp"] },
    { key: "website", label: "Website", synonyms: ["website", "social media / website", "web"] },
    { key: "established_year", label: "Year established", synonyms: ["year established", "established", "year started"] },
    { key: "description", label: "Description", synonyms: ["description", "remarks", "notes"] },
  ],
  sub_chapters: [
    { key: "chapter", label: "Affiliation", required: true, synonyms: ["affiliation", "main charity", "charity", "main chapter"] },
    { key: "name", label: "Chapter name", required: true, synonyms: ["chapter name", "chapter", "chapter (city)", "sub-chapter name", "sub-chapter", "sub chapter", "sub-chapter (city)", "name"] },
    { key: "country", label: "Country", synonyms: ["country"] },
    { key: "city", label: "City", synonyms: ["city"] },
    { key: "region", label: "Region", synonyms: ["region", "province", "state"] },
    { key: "whatsapp_group_link", label: "WhatsApp group link", synonyms: ["whatsapp group link", "whatsapp group", "whatsapp link", "whatsapp"], help: "A https:// link, e.g. https://chat.whatsapp.com/…" },
    { key: "email", label: "Email", synonyms: ["email"] },
    { key: "phone", label: "Phone", synonyms: ["phone", "phone / whatsapp"] },
    { key: "established_year", label: "Year started", synonyms: ["year started", "year established", "established"] },
    { key: "description", label: "Description", synonyms: ["description", "remarks", "notes"] },
  ],
  leadership: [
    { key: "volunteer", label: "Volunteer email or ID", required: true, synonyms: ["volunteer", "email", "volunteer id", "volunteer email"] },
    { key: "role", label: "Management role", required: true, synonyms: ["role", "management role", "leadership role", "position", "lead type"] },
    { key: "chapter", label: "Affiliation", required: true, synonyms: ["affiliation", "main charity", "charity", "main chapter"] },
    { key: "sub_chapter", label: "Chapter", synonyms: ["chapter", "chapter name", "sub-chapter", "sub chapter", "sub-chapter name"] },
    { key: "start_date", label: "Start date", synonyms: ["start date", "since", "associated since (year)"] },
    { key: "notes", label: "Notes", synonyms: ["notes", "remarks"] },
  ],
};

export function normaliseHeader(h: string): string {
  return h.toLowerCase().replace(/\s+/g, " ").replace(/\*/g, "").trim();
}

/** Suggests a mapping {fieldKey: columnIndex} from header names. */
export function autoMap(entity: ImportEntity, headers: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  const used = new Set<number>();
  const norm = headers.map((h) => normaliseHeader(String(h ?? "")));
  for (const f of IMPORT_FIELDS[entity]) {
    const idx = norm.findIndex((h, i) => !used.has(i) && (f.synonyms.includes(h) || h === f.label.toLowerCase()));
    if (idx > -1) {
      map[f.key] = idx;
      used.add(idx);
    }
  }
  return map;
}

export const IMPORT_BATCH_SIZE = 200;
