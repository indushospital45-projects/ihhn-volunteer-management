import { z } from "zod";
import { route, parseJson } from "@/lib/api";
import { findDuplicates } from "@/lib/data/volunteers";
import { optDate, optEmail, optText, optUuid } from "@/lib/validation";

const schema = z.object({
  full_name: z.string().trim().max(150).default(""),
  email: optEmail(),
  phone: optText(40),
  date_of_birth: optDate(),
  exclude_id: optUuid(),
});

export const POST = route(async ({ req }) => {
  const d = await parseJson(req, schema);
  const duplicates = await findDuplicates(d, d.exclude_id);
  // Only identifying details that help the user decide - no contact data.
  return { duplicates: duplicates.map(({ id, volunteer_code, full_name, chapter_name, reason }) => ({ id, volunteer_code, full_name, chapter_name, reason })) };
});
