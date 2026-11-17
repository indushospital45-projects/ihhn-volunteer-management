// Shared labels and option lists (safe to import from client components).

export const VOLUNTEER_STATUSES = ["active", "inactive", "on_leave"] as const;
export type VolunteerStatus = (typeof VOLUNTEER_STATUSES)[number];
export const VOLUNTEER_STATUS_LABELS: Record<VolunteerStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  on_leave: "On Leave",
};

export const ONBOARDING_STATUSES = ["completed", "in_progress", "not_started"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];
export const ONBOARDING_LABELS: Record<OnboardingStatus, string> = {
  completed: "Completed",
  in_progress: "In Progress",
  not_started: "Not Started",
};

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "completed", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  blocked: "Blocked",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const OPEN_TASK_STATUSES: TaskStatus[] = ["todo", "in_progress", "blocked"];

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const PROGRAM_STATUSES = ["planned", "active", "paused", "completed"] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];
export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  planned: "Planned",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

export const ROLE_LEVELS = ["chapter", "sub_chapter", "any"] as const;
export type RoleLevel = (typeof ROLE_LEVELS)[number];
export const ROLE_LEVEL_LABELS: Record<RoleLevel, string> = {
  chapter: "Main chapter",
  sub_chapter: "Sub-chapter",
  any: "Chapter or sub-chapter",
};

export interface AgeGroup {
  label: string;
  min: number;
  max: number | null;
}

export const DEFAULT_AGE_GROUPS: AgeGroup[] = [
  { label: "18–24", min: 18, max: 24 },
  { label: "25–34", min: 25, max: 34 },
  { label: "35–44", min: 35, max: 44 },
  { label: "45–54", min: 45, max: 54 },
  { label: "55+", min: 55, max: null },
];

export const CHART_COLORS = ["#3B5EEB", "#14B8A6", "#F59E0B", "#8B5CF6", "#EC4899", "#0EA5E9", "#84CC16", "#F97316", "#64748B", "#1B2A6B"];
