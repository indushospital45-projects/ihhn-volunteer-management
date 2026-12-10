// Volunteer category chips and round icons (usable from server and client components).
import clsx from "clsx";
import { categoryColour, categoryIcon, type CategoryChipData } from "@/lib/category-style";

const CIRCLE_SIZES = { xs: "h-5 w-5", sm: "h-8 w-8", md: "h-10 w-10" } as const;
const ICON_SIZES = { xs: "h-3 w-3", sm: "h-4 w-4", md: "h-5 w-5" } as const;

/** The round coloured icon of a category (decorative: the name is always shown next to it). */
export function CategoryIconCircle({ icon, colour, size = "md", className }: { icon: string; colour: string; size?: keyof typeof CIRCLE_SIZES; className?: string }) {
  const Icon = categoryIcon(icon);
  return (
    <span aria-hidden className={clsx("flex shrink-0 items-center justify-center rounded-full text-white", categoryColour(colour).circle, CIRCLE_SIZES[size], className)}>
      <Icon className={ICON_SIZES[size]} strokeWidth={2.25} />
    </span>
  );
}

/** One category as a light chip with its icon. */
export function CategoryChip({ category, size = "md" }: { category: CategoryChipData; size?: "sm" | "md" }) {
  const Icon = categoryIcon(category.icon);
  return (
    <span
      className={clsx(
        "inline-flex max-w-full items-center gap-1.5 rounded-full font-medium ring-1 ring-inset",
        categoryColour(category.colour).chip,
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
      )}
      title={category.is_active === false ? `${category.name} (no longer offered)` : category.name}
    >
      <Icon className={size === "sm" ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} aria-hidden />
      <span className="truncate">{category.name}</span>
    </span>
  );
}

/** A volunteer's categories as chips; with `max`, the rest are summarised as "+2 more". */
export function CategoryChips({
  categories,
  max,
  size = "md",
  empty = null,
  className,
}: {
  categories: CategoryChipData[];
  max?: number;
  size?: "sm" | "md";
  empty?: React.ReactNode;
  className?: string;
}) {
  if (!categories.length) return <>{empty}</>;
  const shown = max ? categories.slice(0, max) : categories;
  const rest = categories.length - shown.length;
  return (
    <ul className={clsx("flex flex-wrap gap-1.5", className)} aria-label="Volunteer categories">
      {shown.map((c) => (
        <li key={c.id} className="max-w-full">
          <CategoryChip category={c} size={size} />
        </li>
      ))}
      {rest > 0 && (
        <li className={clsx("self-center text-slate-500", size === "sm" ? "text-[11px]" : "text-xs")} title={categories.slice(shown.length).map((c) => c.name).join(", ")}>
          +{rest} more
        </li>
      )}
    </ul>
  );
}
