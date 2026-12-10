// Icons and colours of volunteer categories (shared by server and client components).
// The database stores a key for each (volunteer_categories.icon / .colour); unknown keys fall back to a default.
import {
  BookOpen,
  Briefcase,
  Calendar,
  Globe,
  GraduationCap,
  HandHeart,
  Handshake,
  Heart,
  Laptop,
  Lightbulb,
  MapPin,
  Megaphone,
  Palette,
  Search,
  Settings,
  Star,
  Stethoscope,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  calendar: { label: "Calendar", icon: Calendar },
  "map-pin": { label: "Map pin", icon: MapPin },
  megaphone: { label: "Megaphone", icon: Megaphone },
  heart: { label: "Heart", icon: Heart },
  "hand-heart": { label: "Helping hand", icon: HandHeart },
  stethoscope: { label: "Stethoscope", icon: Stethoscope },
  laptop: { label: "Laptop", icon: Laptop },
  handshake: { label: "Handshake", icon: Handshake },
  "graduation-cap": { label: "Graduation cap", icon: GraduationCap },
  settings: { label: "Gear", icon: Settings },
  "book-open": { label: "Book", icon: BookOpen },
  search: { label: "Magnifier", icon: Search },
  users: { label: "People", icon: Users },
  briefcase: { label: "Briefcase", icon: Briefcase },
  globe: { label: "Globe", icon: Globe },
  lightbulb: { label: "Light bulb", icon: Lightbulb },
  palette: { label: "Palette", icon: Palette },
  star: { label: "Star", icon: Star },
  tag: { label: "Tag", icon: Tag },
};
export const CATEGORY_ICON_KEYS = Object.keys(CATEGORY_ICONS);

/**
 * Colour palette. `circle`: the round icon (white icon on a solid colour, AA contrast);
 * `chip`: a light chip with dark text; `hex`: charts.
 */
export const CATEGORY_COLOURS: Record<string, { label: string; circle: string; chip: string; hex: string }> = {
  orange: { label: "Orange", circle: "bg-orange-600", chip: "bg-orange-50 text-orange-800 ring-orange-200", hex: "#EA580C" },
  green: { label: "Green", circle: "bg-green-600", chip: "bg-green-50 text-green-800 ring-green-200", hex: "#16A34A" },
  violet: { label: "Violet", circle: "bg-violet-600", chip: "bg-violet-50 text-violet-800 ring-violet-200", hex: "#7C3AED" },
  rose: { label: "Rose", circle: "bg-rose-600", chip: "bg-rose-50 text-rose-800 ring-rose-200", hex: "#E11D48" },
  teal: { label: "Teal", circle: "bg-teal-600", chip: "bg-teal-50 text-teal-800 ring-teal-200", hex: "#0D9488" },
  navy: { label: "Navy", circle: "bg-brand-800", chip: "bg-brand-50 text-brand-800 ring-brand-200", hex: "#1B2A6B" },
  lime: { label: "Olive", circle: "bg-lime-700", chip: "bg-lime-50 text-lime-800 ring-lime-200", hex: "#4D7C0F" },
  amber: { label: "Amber", circle: "bg-amber-600", chip: "bg-amber-50 text-amber-800 ring-amber-200", hex: "#D97706" },
  cyan: { label: "Cyan", circle: "bg-cyan-700", chip: "bg-cyan-50 text-cyan-800 ring-cyan-200", hex: "#0E7490" },
  purple: { label: "Purple", circle: "bg-purple-600", chip: "bg-purple-50 text-purple-800 ring-purple-200", hex: "#9333EA" },
  emerald: { label: "Emerald", circle: "bg-emerald-600", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200", hex: "#059669" },
  blue: { label: "Blue", circle: "bg-blue-600", chip: "bg-blue-50 text-blue-800 ring-blue-200", hex: "#2563EB" },
  pink: { label: "Pink", circle: "bg-pink-600", chip: "bg-pink-50 text-pink-800 ring-pink-200", hex: "#DB2777" },
  slate: { label: "Grey", circle: "bg-slate-600", chip: "bg-slate-100 text-slate-700 ring-slate-200", hex: "#475569" },
};
export const CATEGORY_COLOUR_KEYS = Object.keys(CATEGORY_COLOURS);

export function categoryIcon(key: string | null | undefined): LucideIcon {
  return (key && CATEGORY_ICONS[key]?.icon) || Tag;
}
export function categoryColour(key: string | null | undefined) {
  return (key && CATEGORY_COLOURS[key]) || CATEGORY_COLOURS.slate;
}

/** A category as shown on chips and in lists. */
export interface CategoryChipData {
  id: string;
  name: string;
  icon: string;
  colour: string;
  is_active?: boolean;
}
