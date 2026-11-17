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
  volunteers: "Volunteers (incl. chapter & sub-chapter leads)",
  chapters: "Main chapters",
  sub_chapters: "Sub-chapters",
  leadership: "Leadership assignments",
};

export const IMPORT_FIELDS: Record<ImportEntity, ImportField[]> = {
  volunteers: [
    { key: "volunteer_code", label: "Volunteer ID", synonyms: ["volunteer id", "volunteer code", "id", "vol id"], help: "Used to match existing records in update mode" },
    { key: "full_name", label: "Full name", required: true, synonyms: ["full name", "name", "volunteer name", "lead – full name", "lead - full name", "chapter lead – full name", "sub-chapter lead – full name", "member name"] },
    { key: "email", label: "Email", synonyms: ["email", "email address", "e-mail"] },
    { key: "phone_code", label: "Dialing code", synonyms: ["dialing code", "country code", "phone code"] },
    { key: "phone", label: "Phone", synonyms: ["phone", "phone / whatsapp", "phone/whatsapp", "mobile", "whatsapp", "phone number", "contact"] },
    { key: "chapter", label: "Main chapter", required: true, synonyms: ["main chapter", "chapter", "chapter name"] },
    { key: "sub_chapter", label: "Sub-chapter", synonyms: ["sub-chapter", "sub chapter", "sub-chapter name", "sub-chapter (city)", "subchapter"] },
    { key: "city", label: "City", synonyms: ["city", "city of residence", "location"] },
    { key: "designation", label: "Designation / role", synonyms: ["designation", "role", "designation / title in team", "title"] },
    { key: "profession", label: "Profession", synonyms: ["profession", "occupation", "profession / occupation"] },
    { key: "date_of_birth", label: "Date of birth", synonyms: ["date of birth", "dob", "birth date"] },
    { key: "start_date", label: "Volunteer since", synonyms: ["start date", "joining date", "associated since", "associated since (year)", "volunteer since"], help: "A date, or a year such as 2019" },
    { key: "status", label: "Status", synonyms: ["status", "volunteer status"], help: "Active, Inactive or On Leave" },
    { key: "onboarding_status", label: "SOP / onboarding status", synonyms: ["sop / onboarding status", "onboarding status", "onboarding", "sop status"] },
    { key: "skills", label: "Skills", synonyms: ["skills", "key skills", "expertise"] },
    { key: "current_responsibilities", label: "Current responsibilities", synonyms: ["current activity / task", "current responsibilities", "what they are currently doing", "current task"] },
    { key: "programs", label: "Programs (comma separated)", synonyms: ["programs", "program", "associated ihhn program", "associated ihhn program(s)"], help: "Must match existing program names" },
    { key: "notes", label: "Notes", synonyms: ["notes", "remarks", "comments", "association with ihhn (role / program)"] },
    { key: "leadership_role", label: "Leadership role", synonyms: ["leadership role", "lead type", "leadership position"], help: "e.g. Chapter Lead – creates an active leadership assignment" },
  ],
  chapters: [
    { key: "name", label: "Main chapter name", required: true, synonyms: ["main chapter", "chapter", "chapter name", "name"] },
    { key: "email", label: "Email", synonyms: ["email", "chapter email"] },
    { key: "phone", label: "Phone", synonyms: ["phone", "phone / whatsapp"] },
    { key: "website", label: "Website", synonyms: ["website", "social media / website", "web"] },
    { key: "established_year", label: "Year established", synonyms: ["year established", "established", "year started"] },
    { key: "description", label: "Description", synonyms: ["description", "remarks", "notes"] },
  ],
  sub_chapters: [
    { key: "chapter", label: "Main chapter", required: true, synonyms: ["main chapter", "chapter"] },
    { key: "name", label: "Sub-chapter name", required: true, synonyms: ["sub-chapter name", "sub-chapter", "sub chapter", "sub-chapter (city)", "name"] },
    { key: "city", label: "City", synonyms: ["city"] },
    { key: "email", label: "Email", synonyms: ["email"] },
    { key: "phone", label: "Phone", synonyms: ["phone", "phone / whatsapp"] },
    { key: "established_year", label: "Year started", synonyms: ["year started", "year established", "established"] },
    { key: "description", label: "Description", synonyms: ["description", "remarks", "notes"] },
  ],
  leadership: [
    { key: "volunteer", label: "Volunteer email or ID", required: true, synonyms: ["volunteer", "email", "volunteer id", "volunteer email"] },
    { key: "role", label: "Leadership role", required: true, synonyms: ["role", "leadership role", "position", "lead type"] },
    { key: "chapter", label: "Main chapter", required: true, synonyms: ["main chapter", "chapter"] },
    { key: "sub_chapter", label: "Sub-chapter", synonyms: ["sub-chapter", "sub chapter", "sub-chapter name"] },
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
