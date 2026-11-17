"use client";
import { Field, Select } from "@/components/client/form";

export interface UnitOptionsProps {
  chapters: { id: string; name: string }[];
  subChapters: { id: string; name: string; chapter_id: string }[];
}

/** Main chapter + sub-chapter selects; the sub-chapter list follows the chosen chapter. */
export function UnitFields({
  options,
  chapterId,
  subChapterId,
  onChange,
  errors,
  subRequired,
  subLabel = "Sub-chapter",
  disabled,
}: {
  options: UnitOptionsProps;
  chapterId: string;
  subChapterId: string;
  onChange: (chapterId: string, subChapterId: string) => void;
  errors?: Record<string, string>;
  subRequired?: boolean;
  subLabel?: string;
  disabled?: boolean;
}) {
  const subs = options.subChapters.filter((s) => s.chapter_id === chapterId);
  return (
    <>
      <Field label="Main chapter" required error={errors?.chapter_id}>
        <Select
          value={chapterId}
          disabled={disabled}
          invalid={!!errors?.chapter_id}
          onChange={(e) => {
            const next = e.target.value;
            const keep = options.subChapters.some((s) => s.id === subChapterId && s.chapter_id === next);
            onChange(next, keep ? subChapterId : "");
          }}
        >
          <option value="">Select a main chapter…</option>
          {options.chapters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={subLabel} required={subRequired} error={errors?.sub_chapter_id} hint={!chapterId ? "Select a main chapter first" : subs.length === 0 ? "This chapter has no sub-chapters" : undefined}>
        <Select value={subChapterId} disabled={disabled || !chapterId} invalid={!!errors?.sub_chapter_id} onChange={(e) => onChange(chapterId, e.target.value)}>
          <option value="">{subRequired ? "Select a sub-chapter…" : "— Main chapter level (no sub-chapter) —"}</option>
          {subs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}
