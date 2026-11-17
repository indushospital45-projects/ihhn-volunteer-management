import { z } from "zod";
import { route, parseJson, forbidden } from "@/lib/api";
import { canWrite } from "@/lib/permissions";
import { transaction } from "@/lib/db";
import { processImportBatch, recordImportRun } from "@/lib/import";
import { IMPORT_BATCH_SIZE, IMPORT_ENTITIES } from "@/lib/import-fields";

export const maxDuration = 60;

const schema = z.object({
  entity: z.enum(IMPORT_ENTITIES),
  mode: z.enum(["create", "update", "upsert"]),
  dryRun: z.boolean(),
  fileName: z.string().max(200).nullable().optional(),
  createMissingSubChapters: z.boolean().optional(),
  rows: z
    .array(z.object({ row: z.number().int().min(1), values: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])) }))
    .min(1)
    .max(IMPORT_BATCH_SIZE),
});

class DryRunRollback extends Error {}

export const POST = route(async ({ req, user }) => {
  if (!canWrite(user)) throw forbidden("Read-only users cannot import data.");
  const d = await parseJson(req, schema);
  let results: Awaited<ReturnType<typeof processImportBatch>> = [];
  try {
    await transaction(async (client) => {
      results = await processImportBatch(client, user, d.entity, d.mode, d.rows, { createMissingSubChapters: d.createMissingSubChapters });
      if (d.dryRun) throw new DryRunRollback();
    });
  } catch (err) {
    if (!(err instanceof DryRunRollback)) throw err;
  }
  if (!d.dryRun) await recordImportRun(user, { entity: d.entity, mode: d.mode, fileName: d.fileName ?? null, results });
  return { results };
});
