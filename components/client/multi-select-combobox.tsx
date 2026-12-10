"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Search } from "lucide-react";
import clsx from "clsx";

/** How many options are rendered at first and per "Show more" (all options are searchable at once). */
const PAGE = 50;
/** Preferred list height; it shrinks to the space available and opens upward when there is more room above. */
const PREFERRED_HEIGHT = 360;
const GAP = 6;
const EDGE = 8;

interface Placement {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  up: boolean;
}

/**
 * Where the floating list goes: under the input, or above it when there is not enough room below. Uses the visual
 * viewport on phones and tablets, so an open on-screen keyboard is taken into account.
 */
function place(anchor: HTMLElement): Placement {
  const r = anchor.getBoundingClientRect();
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  const viewTop = vv ? vv.offsetTop : 0;
  const viewBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const viewWidth = document.documentElement.clientWidth || window.innerWidth;
  const below = viewBottom - r.bottom - GAP - EDGE;
  const above = r.top - viewTop - GAP - EDGE;
  const up = below < Math.min(PREFERRED_HEIGHT, 220) && above > below;
  const width = Math.min(Math.max(r.width, 260), viewWidth - 2 * EDGE);
  const left = Math.min(Math.max(r.left, EDGE), viewWidth - width - EDGE);
  const maxHeight = Math.max(120, Math.min(PREFERRED_HEIGHT, up ? above : below));
  return up
    ? { left, width, bottom: window.innerHeight - r.top + GAP, maxHeight, up }
    : { left, width, top: r.bottom + GAP, maxHeight, up };
}

export interface ComboboxGroup {
  key: string;
  label: ReactNode;
}

/**
 * Searchable multi-select dropdown used by every "pick several" field (events on the volunteer form, volunteers on
 * an event, program teams, plan tags).
 *
 * - The list is rendered in a portal with fixed positioning, so cards with overflow:hidden or transforms never
 *   clip it; it opens upward when there is not enough space below and scrolls within a sensible max-height.
 * - The search box is the input itself (combobox pattern). Every option is searchable; the list shows 50 at a time
 *   and really loads more ("Show more", or automatically when scrolled to the end).
 * - Keyboard: ↓/↑ move, Home/End jump, Enter selects / unselects the highlighted option, Escape closes.
 * - Selected items are shown by the caller (chips), so they stay visible whatever the search.
 */
export function MultiSelectCombobox<T>({
  items,
  query,
  onQueryChange,
  getKey,
  isSelected,
  onToggle,
  renderItem,
  groupOf,
  placeholder,
  ariaLabel,
  emptyText,
  totalCount,
  invalid,
  describedBy,
}: {
  /** the options matching the query, in display order (grouped options must be consecutive) */
  items: T[];
  query: string;
  onQueryChange: (q: string) => void;
  getKey: (item: T) => string;
  isSelected: (item: T) => boolean;
  onToggle: (item: T) => void;
  /** the option's text (title, detail …); the check box is drawn by the combobox */
  renderItem: (item: T, selected: boolean) => ReactNode;
  /** optional group heading of an option */
  groupOf?: (item: T) => ComboboxGroup;
  placeholder: string;
  ariaLabel: string;
  /** shown when there are no options at all */
  emptyText: string;
  /** number of options before filtering (decides between emptyText and "No matches") */
  totalCount: number;
  invalid?: boolean;
  describedBy?: string;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-opt-${i}`;
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const [pos, setPos] = useState<Placement | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const visible = items.slice(0, shown);
  const more = items.length - visible.length;

  // a new search starts at the top, with the first page
  useEffect(() => {
    setActive(0);
    setShown(PAGE);
    if (list.current) list.current.scrollTop = 0;
  }, [query]);

  const reposition = useCallback(() => {
    if (input.current) setPos(place(input.current));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reposition);
    };
    // capture: also follow scrolling inside scrollable containers
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    window.visualViewport?.addEventListener("resize", onMove);
    window.visualViewport?.addEventListener("scroll", onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      window.visualViewport?.removeEventListener("resize", onMove);
      window.visualViewport?.removeEventListener("scroll", onMove);
    };
  }, [open, reposition, items.length]);

  // close on a click / tap outside the input and the floating list
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (wrap.current?.contains(t) || list.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  // keep the highlighted option in view
  useEffect(() => {
    if (!open) return;
    document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  function move(to: number) {
    if (!items.length) return;
    const n = Math.max(0, Math.min(items.length - 1, to));
    if (n >= shown) setShown(Math.ceil((n + 1) / PAGE) * PAGE);
    setActive(n);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) setOpen(true);
        else move(active + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) setOpen(true);
        else move(active - 1);
        break;
      case "Home":
        if (open && items.length) {
          e.preventDefault();
          move(0);
        }
        break;
      case "End":
        if (open && items.length) {
          e.preventDefault();
          move(items.length - 1);
        }
        break;
      case "Enter":
        // never submits the form
        e.preventDefault();
        if (!open) setOpen(true);
        else if (items[active]) onToggle(items[active]);
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
        } else if (query) onQueryChange("");
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  function onScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (more > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 48) setShown((s) => s + PAGE);
  }

  let lastGroup: string | null = null;
  const popover =
    open && pos && mounted
      ? createPortal(
          <div
            ref={list}
            id={listId}
            role="listbox"
            aria-multiselectable
            aria-label={ariaLabel}
            // keep the focus (and the on-screen keyboard) in the search box when an option is clicked
            onMouseDown={(e) => e.preventDefault()}
            onScroll={onScroll}
            style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
            className={clsx(
              "z-[70] overflow-y-auto overscroll-contain rounded-xl border border-slate-200/80 bg-white p-1 shadow-xl shadow-slate-900/15",
              pos.up ? "origin-bottom" : "origin-top",
            )}
          >
            {totalCount === 0 ? (
              <p className="px-3 py-3 text-sm text-slate-500">{emptyText}</p>
            ) : items.length === 0 ? (
              <p className="px-3 py-3 text-sm text-slate-500">No matches for “{query.trim()}”.</p>
            ) : (
              <>
                <p className="px-3 pb-1 pt-1.5 text-[11px] text-slate-400" aria-hidden>
                  {items.length.toLocaleString("en-US")} {query.trim() ? "matching" : "available"}
                  {more > 0 ? ` · showing ${visible.length}` : ""}
                </p>
                {visible.map((item, i) => {
                  const on = isSelected(item);
                  const g = groupOf?.(item);
                  const heading = g && g.key !== lastGroup ? g : null;
                  if (g) lastGroup = g.key;
                  return (
                    <div key={getKey(item)}>
                      {heading && (
                        <p role="presentation" className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {heading.label}
                        </p>
                      )}
                      <div
                        id={optionId(i)}
                        role="option"
                        aria-selected={on}
                        onClick={() => {
                          setActive(i);
                          onToggle(item);
                        }}
                        onMouseMove={() => active !== i && setActive(i)}
                        className={clsx(
                          "flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm sm:py-1.5",
                          i === active && "bg-slate-100",
                          on && "text-brand-800",
                          on && i !== active && "bg-brand-50",
                        )}
                      >
                        <span className={clsx("flex h-4 w-4 shrink-0 items-center justify-center rounded border", on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white")}>
                          {on && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">{renderItem(item, on)}</span>
                      </div>
                    </div>
                  );
                })}
                {more > 0 && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShown((s) => s + PAGE)}
                    className="mt-1 w-full rounded-lg px-3 py-2 text-center text-xs font-medium text-brand-700 hover:bg-brand-50"
                  >
                    Show {Math.min(PAGE, more)} more ({more.toLocaleString("en-US")} not shown yet)
                  </button>
                )}
              </>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={wrap} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        ref={input}
        type="search"
        value={query}
        onChange={(e) => {
          onQueryChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && items.length ? optionId(active) : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        className={clsx(
          "w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm shadow-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100",
          invalid ? "border-rose-300" : "border-slate-200",
        )}
      />
      {popover}
    </div>
  );
}
