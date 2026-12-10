"use client";
import clsx from "clsx";
import { Check } from "lucide-react";
import { Field, FormError, Input, Textarea } from "@/components/client/form";
import { useForm } from "@/components/client/use-form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { CATEGORY_COLOURS, CATEGORY_ICONS } from "@/lib/category-style";
import { CategoryIconCircle } from "@/components/category-chips";

export interface VolunteerCategoryFormRow {
  id?: string;
  name: string;
  description: string | null;
  icon: string;
  colour: string;
  sort_order: number;
}

const BACK = "/settings?tab=volunteer-categories";

/** Add or edit a volunteer category (Settings → Volunteer categories). */
export function VolunteerCategoryForm({ initial, returnTo }: { initial?: VolunteerCategoryFormRow; returnTo: string | null }) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    icon: initial?.icon ?? "tag",
    colour: initial?.colour ?? "slate",
    sort_order: String(initial?.sort_order ?? 100),
  });
  async function save() {
    const res = await f.submit(edit ? `/api/volunteer-categories/${initial!.id}` : "/api/volunteer-categories", edit ? "PATCH" : "POST");
    if (!res.ok) return;
    done(edit ? "Volunteer category updated" : "Volunteer category added", returnTo, BACK);
  }
  const pick = (key: "icon" | "colour", v: string) => {
    f.setValue(key, v);
    if (f.errors[key]) f.setErrors((er) => ({ ...er, [key]: "" }));
  };

  return (
    <FormPage cancelHref={returnTo ?? BACK} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Add category"}>
      <FormError message={f.formError} />

      {/* live preview: how the row looks on the volunteer form */}
      <div aria-hidden className="flex items-start gap-3 rounded-xl border border-brand-500 bg-brand-50/60 p-3 ring-1 ring-brand-500 sm:max-w-md">
        <CategoryIconCircle icon={f.values.icon} colour={f.values.colour} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{f.values.name || "Category name"}</p>
          <p className="text-xs text-slate-500">{f.values.description || "Short description shown under the name"}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name" required error={f.errors.name} hint="For example: Event Management & Coordination">
          <Input {...f.bind("name")} maxLength={120} />
        </Field>
        <Field label="Display order" hint="Lower numbers are listed first. You can also use the arrows in the list." error={f.errors.sort_order}>
          <Input inputMode="numeric" {...f.bind("sort_order")} />
        </Field>
        <Field label="Description" error={f.errors.description} hint="One short line, shown under the name on the volunteer form." className="sm:col-span-2">
          <Textarea rows={2} maxLength={300} {...f.bind("description")} />
        </Field>
      </div>

      <fieldset aria-describedby={f.errors.icon ? "icon-error" : undefined}>
        <legend className="mb-2 text-[13px] font-medium text-slate-700">Icon</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {Object.entries(CATEGORY_ICONS).map(([key, { label, icon: Icon }]) => {
            const on = f.values.icon === key;
            return (
              <label
                key={key}
                title={label}
                className={clsx(
                  "flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-2 text-[11px] transition focus-within:ring-4 focus-within:ring-brand-500/20",
                  on ? "border-brand-500 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600 hover:border-slate-300",
                )}
              >
                <input type="radio" name="icon" value={key} checked={on} onChange={() => pick("icon", key)} className="sr-only" />
                <Icon className="h-5 w-5" aria-hidden />
                <span className="truncate">{label}</span>
              </label>
            );
          })}
        </div>
        {f.errors.icon && <p id="icon-error" className="mt-1 text-xs font-medium text-red-600">{f.errors.icon}</p>}
      </fieldset>

      <fieldset aria-describedby={f.errors.colour ? "colour-error" : undefined}>
        <legend className="mb-2 text-[13px] font-medium text-slate-700">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_COLOURS).map(([key, c]) => {
            const on = f.values.colour === key;
            return (
              <label
                key={key}
                className={clsx(
                  "flex cursor-pointer items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs transition focus-within:ring-4 focus-within:ring-brand-500/20",
                  on ? "border-brand-500 bg-brand-50 font-medium text-slate-900" : "border-slate-200 text-slate-600 hover:border-slate-300",
                )}
              >
                <input type="radio" name="colour" value={key} checked={on} onChange={() => pick("colour", key)} className="sr-only" />
                <span aria-hidden className={clsx("flex h-6 w-6 items-center justify-center rounded-full text-white", c.circle)}>
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                {c.label}
              </label>
            );
          })}
        </div>
        {f.errors.colour && <p id="colour-error" className="mt-1 text-xs font-medium text-red-600">{f.errors.colour}</p>}
      </fieldset>
    </FormPage>
  );
}
