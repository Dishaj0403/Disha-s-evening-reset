export type CategoryId = "low_energy" | "creative" | "physical" | "uncategorized";

export type CategoryFilter = CategoryId | "all";

export type DurationTag = "quick" | "cozy" | "any";

export type DurationFilter = "all" | "quick" | "cozy";

export type SessionStatus = "SUGGESTED" | "STARTED" | "COMPLETED" | "SKIPPED";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  emoji: string;
  tagline: string;
  accent: string;
  softBg: string;
  border: string;
}

export interface DurationMeta {
  id: DurationTag;
  label: string;
  shortLabel: string;
  emoji: string;
}

export interface StarterIdea {
  id: string;
  title: string;
  category: CategoryId;
  emoji: string;
  duration: DurationTag;
  note: string;
  minStreakDays?: number;
  cooldownDays?: number;
}

export interface Idea {
  id: string;
  title: string;
  category: CategoryId;
  emoji: string;
  duration: DurationTag;
  note: string;
  minStreakDays: number;
  cooldownDays: number;
  isDefault: boolean;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  ideaId: string;
  title: string;
  category: CategoryId;
  emoji: string;
  completedAt: string;
  source?: "session" | "legacy";
}

export interface ResetSession {
  id: string;
  ideaId: string;
  title: string;
  category: CategoryId;
  emoji: string;
  duration: DurationTag;
  status: SessionStatus;
  suggestedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  skippedAt: string | null;
  updatedAt: string;
}

export interface JarMeta {
  seedVersion: number;
  bestStreak: number;
}

export interface WeeklyRecap {
  weekKey: string;
  weekStart: string;
  weekEnd: string;
  totalCompleted: number;
  totalStarted: number;
  totalSkipped: number;
  topCategory: CategoryId | "none";
  topIdeaTitle: string;
  topIdeaEmoji: string;
  streakAtRecap: number;
  completedTitles: string[];
  generatedAt: string;
  source: "github-actions" | "in-app";
}

export type CategoryCounts = Record<CategoryFilter, number>;

export interface IdeasSnapshot {
  ideas: Idea[];
  counts: CategoryCounts;
}

export interface CooldownStatus {
  onCooldown: boolean;
  remainingMs: number;
  endsAt: string | null;
  label: string;
}

export interface RandomIdeaResult {
  idea: Idea;
  cycled: boolean;
  poolSize: number;
}

export interface SmartPickResult {
  idea: Idea | null;
  cycled: boolean;
  poolSize: number;
  lockedCount: number;
  restingCount: number;
  nextWakeAt: string | null;
  usedRestingOverride: boolean;
}

export interface CreateIdeaPayload {
  title: string;
  category: CategoryId;
  emoji?: string;
  duration?: DurationTag;
  note?: string;
  minStreakDays?: number;
  cooldownDays?: number;
}

export interface ValidatedIdeaInput {
  title: string;
  category: CategoryId;
  emoji: string;
  duration: DurationTag;
  note: string;
  minStreakDays: number;
  cooldownDays: number;
}

export interface CalendarDayCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  entries: HistoryEntry[];
}
