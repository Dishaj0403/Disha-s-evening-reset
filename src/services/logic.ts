import type {
  CalendarDayCell,
  CategoryCounts,
  CategoryFilter,
  CategoryId,
  CooldownStatus,
  CreateIdeaPayload,
  DurationFilter,
  DurationTag,
  HistoryEntry,
  Idea,
  RandomIdeaResult,
  ResetSession,
  SessionStatus,
  SmartPickResult,
  StarterIdea,
  ValidatedIdeaInput,
  WeeklyRecap,
} from "../types/reset";

export const MAX_TITLE_LENGTH = 80;
export const MAX_EMOJI_LENGTH = 12;
export const MAX_NOTE_LENGTH = 160;
export const DEFAULT_COOLDOWN_DAYS = 3;
export const MAX_DAYS_SETTING = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export const VALID_CATEGORIES: readonly CategoryId[] = [
  "low_energy",
  "creative",
  "physical",
  "uncategorized",
];

export const VALID_DURATIONS: readonly DurationTag[] = ["quick", "cozy", "any"];

export const DEFAULT_EMOJI_BY_CATEGORY: Record<CategoryId, string> = {
  low_energy: "🕯️",
  creative: "🎨",
  physical: "🌷",
  uncategorized: "✨",
};

const VALID_TRANSITIONS: Record<SessionStatus, readonly SessionStatus[]> = {
  SUGGESTED: ["STARTED", "COMPLETED", "SKIPPED"],
  STARTED: ["COMPLETED", "SKIPPED"],
  COMPLETED: [],
  SKIPPED: [],
};

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === "string" && VALID_CATEGORIES.includes(value as CategoryId);
}

export function isDurationTag(value: unknown): value is DurationTag {
  return typeof value === "string" && VALID_DURATIONS.includes(value as DurationTag);
}

export function isSessionStatus(value: unknown): value is SessionStatus {
  return (
    value === "SUGGESTED" ||
    value === "STARTED" ||
    value === "COMPLETED" ||
    value === "SKIPPED"
  );
}

export function canTransitionSession(from: SessionStatus, to: SessionStatus): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

export function normalizeText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

function clampWholeDays(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(MAX_DAYS_SETTING, Math.floor(num)));
}

export function validateNewIdea(
  payload: CreateIdeaPayload
): { ok: true; value: ValidatedIdeaInput } | { ok: false; error: string } {
  const title = normalizeText(payload.title);
  if (!title) {
    return { ok: false, error: "Give your evening break idea a cute little name first." };
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `Keep the idea name under ${MAX_TITLE_LENGTH} characters.` };
  }
  if (!isCategoryId(payload.category)) {
    return { ok: false, error: "Please choose one of the four evening reset categories." };
  }
  const duration: DurationTag = isDurationTag(payload.duration) ? payload.duration : "any";
  const note = normalizeText(payload.note);
  if (note.length > MAX_NOTE_LENGTH) {
    return { ok: false, error: `Keep the tiny note under ${MAX_NOTE_LENGTH} characters.` };
  }
  const emojiRaw = normalizeText(payload.emoji);
  const emoji =
    emojiRaw && emojiRaw.length <= MAX_EMOJI_LENGTH
      ? emojiRaw
      : DEFAULT_EMOJI_BY_CATEGORY[payload.category];

  return {
    ok: true,
    value: {
      title,
      category: payload.category,
      emoji,
      duration,
      note,
      minStreakDays: clampWholeDays(payload.minStreakDays, 0),
      cooldownDays: clampWholeDays(payload.cooldownDays, DEFAULT_COOLDOWN_DAYS),
    },
  };
}

export function countIdeasByCategory(ideas: Idea[]): CategoryCounts {
  const counts: CategoryCounts = {
    all: ideas.length,
    low_energy: 0,
    creative: 0,
    physical: 0,
    uncategorized: 0,
  };
  for (const idea of ideas) {
    if (idea.category in counts) {
      counts[idea.category] += 1;
    }
  }
  return counts;
}

export function filterIdeasByPool(
  ideas: Idea[],
  category: CategoryFilter,
  durationFilter: DurationFilter = "all"
): Idea[] {
  return ideas.filter((idea) => {
    const matchesCategory = category === "all" || idea.category === category;
    if (!matchesCategory) return false;
    if (durationFilter === "all") return true;
    return idea.duration === durationFilter || idea.duration === "any";
  });
}

export function isIdeaUnlocked(
  idea: Pick<Idea, "minStreakDays">,
  bestStreak: number
): boolean {
  const required = Math.max(0, idea.minStreakDays ?? 0);
  return bestStreak >= required;
}

export function formatRemainingCooldown(remainingMs: number): string {
  if (remainingMs <= 0) return "";
  const days = Math.ceil(remainingMs / DAY_MS);
  if (remainingMs >= DAY_MS) {
    return `${days}d left`;
  }
  const hours = Math.max(1, Math.ceil(remainingMs / HOUR_MS));
  return `${hours}h left`;
}

export function getCooldownStatus(
  idea: Pick<Idea, "id" | "cooldownDays">,
  completedEvents: Pick<HistoryEntry, "ideaId" | "completedAt">[],
  now: Date = new Date()
): CooldownStatus {
  const cooldownDays = Math.max(0, idea.cooldownDays ?? DEFAULT_COOLDOWN_DAYS);
  if (cooldownDays === 0) {
    return { onCooldown: false, remainingMs: 0, endsAt: null, label: "" };
  }

  let latestMs = -Infinity;
  for (const event of completedEvents) {
    if (event.ideaId !== idea.id) continue;
    const ms = new Date(event.completedAt).getTime();
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
    }
  }

  if (!Number.isFinite(latestMs)) {
    return { onCooldown: false, remainingMs: 0, endsAt: null, label: "" };
  }

  const endMs = latestMs + cooldownDays * DAY_MS;
  const remainingMs = endMs - now.getTime();
  if (remainingMs <= 0) {
    return { onCooldown: false, remainingMs: 0, endsAt: null, label: "" };
  }

  return {
    onCooldown: true,
    remainingMs,
    endsAt: new Date(endMs).toISOString(),
    label: formatRemainingCooldown(remainingMs),
  };
}

export function pickRandomIdeaFromPool(
  ideas: Idea[],
  category: CategoryFilter,
  durationFilter: DurationFilter,
  excludeIds: string[],
  rng: () => number = Math.random
): RandomIdeaResult | null {
  const pool = filterIdeasByPool(ideas, category, durationFilter);
  if (pool.length === 0) return null;

  const excluded = new Set(excludeIds);
  const freshPool = pool.filter((idea) => !excluded.has(idea.id));

  let candidatePool = freshPool;
  let cycled = false;

  if (freshPool.length === 0) {
    cycled = true;
    const lastId = excludeIds[excludeIds.length - 1];
    const withoutImmediateRepeat =
      pool.length > 1 && lastId ? pool.filter((idea) => idea.id !== lastId) : pool;
    candidatePool = withoutImmediateRepeat.length > 0 ? withoutImmediateRepeat : pool;
  }

  const index = Math.floor(rng() * candidatePool.length) % candidatePool.length;
  return {
    idea: candidatePool[index],
    cycled,
    poolSize: pool.length,
  };
}

export function pickRandomIdeaWithRules(
  ideas: Idea[],
  category: CategoryFilter,
  durationFilter: DurationFilter,
  excludeIds: string[],
  completedEvents: Pick<HistoryEntry, "ideaId" | "completedAt">[],
  bestStreak: number,
  options: {
    allowResting?: boolean;
    now?: Date;
    rng?: () => number;
  } = {}
): SmartPickResult {
  const now = options.now ?? new Date();
  const rng = options.rng ?? Math.random;
  const matching = filterIdeasByPool(ideas, category, durationFilter);
  const unlocked = matching.filter((idea) => isIdeaUnlocked(idea, bestStreak));
  const lockedCount = matching.length - unlocked.length;

  const available: Idea[] = [];
  const resting: Array<{ idea: Idea; endsAt: string; remainingMs: number }> = [];

  for (const idea of unlocked) {
    const cd = getCooldownStatus(idea, completedEvents, now);
    if (cd.onCooldown && cd.endsAt) {
      resting.push({ idea, endsAt: cd.endsAt, remainingMs: cd.remainingMs });
    } else {
      available.push(idea);
    }
  }

  resting.sort((a, b) => a.remainingMs - b.remainingMs);
  const nextWakeAt = resting[0]?.endsAt ?? null;

  if (available.length > 0) {
    const picked = pickRandomIdeaFromPool(available, "all", "all", excludeIds, rng);
    return {
      idea: picked?.idea ?? null,
      cycled: picked?.cycled ?? false,
      poolSize: available.length,
      lockedCount,
      restingCount: resting.length,
      nextWakeAt,
      usedRestingOverride: false,
    };
  }

  if (options.allowResting && unlocked.length > 0) {
    const picked = pickRandomIdeaFromPool(unlocked, "all", "all", excludeIds, rng);
    return {
      idea: picked?.idea ?? null,
      cycled: picked?.cycled ?? false,
      poolSize: unlocked.length,
      lockedCount,
      restingCount: resting.length,
      nextWakeAt,
      usedRestingOverride: true,
    };
  }

  return {
    idea: null,
    cycled: false,
    poolSize: 0,
    lockedCount,
    restingCount: resting.length,
    nextWakeAt,
    usedRestingOverride: false,
  };
}

export function findMissingStarterIdeas(
  existingIdeas: Pick<Idea, "id">[],
  starterIdeas: StarterIdea[]
): StarterIdea[] {
  const existingIds = new Set(existingIdeas.map((idea) => idea.id));
  return starterIdeas.filter((starter) => !existingIds.has(starter.id));
}

export function mergeCompletedEvents(
  sessions: ResetSession[],
  legacyHistory: HistoryEntry[]
): HistoryEntry[] {
  const fromSessions: HistoryEntry[] = sessions
    .filter((s) => s.status === "COMPLETED" && s.completedAt)
    .map((s) => ({
      id: s.id,
      ideaId: s.ideaId,
      title: s.title,
      category: s.category,
      emoji: s.emoji,
      completedAt: s.completedAt as string,
      source: "session" as const,
    }));

  const fromLegacy: HistoryEntry[] = legacyHistory.map((h) => ({
    ...h,
    source: "legacy" as const,
  }));

  return [...fromSessions, ...fromLegacy].sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt)
  );
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseEntryDateKey(iso: string): string {
  return toLocalDateKey(new Date(iso));
}

export function computeEveningStreak(
  entries: Pick<HistoryEntry, "completedAt">[],
  now: Date = new Date()
): { current: number; completedToday: boolean; totalDays: number } {
  const daySet = new Set(entries.map((entry) => parseEntryDateKey(entry.completedAt)));
  const todayKey = toLocalDateKey(now);
  const completedToday = daySet.has(todayKey);

  if (daySet.size === 0) {
    return { current: 0, completedToday: false, totalDays: 0 };
  }

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!completedToday) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (daySet.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    current: streak,
    completedToday,
    totalDays: daySet.size,
  };
}

export function buildMonthCalendar(
  entries: HistoryEntry[],
  year: number,
  monthIndex: number,
  now: Date = new Date()
): CalendarDayCell[] {
  const byDay = new Map<string, HistoryEntry[]>();
  for (const entry of entries) {
    const key = parseEntryDateKey(entry.completedAt);
    const existing = byDay.get(key);
    if (existing) {
      existing.push(entry);
    } else {
      byDay.set(key, [entry]);
    }
  }

  const todayKey = toLocalDateKey(now);
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: CalendarDayCell[] = [];
  for (let pad = 0; pad < startWeekday; pad += 1) {
    const d = new Date(year, monthIndex, pad - startWeekday + 1);
    const key = toLocalDateKey(d);
    cells.push({
      dateKey: key,
      dayNumber: d.getDate(),
      inCurrentMonth: false,
      isToday: key === todayKey,
      entries: byDay.get(key) ?? [],
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const d = new Date(year, monthIndex, day);
    const key = toLocalDateKey(d);
    cells.push({
      dateKey: key,
      dayNumber: day,
      inCurrentMonth: true,
      isToday: key === todayKey,
      entries: byDay.get(key) ?? [],
    });
  }

  return cells;
}

export function getIsoWeekKey(date: Date): { weekKey: string; weekStart: string; weekEnd: string } {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = local.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(local);
  monday.setDate(local.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  // ISO week number from Thursday of this week
  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  const firstJan = new Date(thursday.getFullYear(), 0, 1);
  const weekNum = Math.ceil(((thursday.getTime() - firstJan.getTime()) / DAY_MS + 1) / 7);

  return {
    weekKey: `${thursday.getFullYear()}-W${String(weekNum).padStart(2, "0")}`,
    weekStart: toLocalDateKey(monday),
    weekEnd: toLocalDateKey(sunday),
  };
}

export function buildWeeklyRecap(
  sessions: ResetSession[],
  legacyHistory: HistoryEntry[],
  streakAtRecap: number,
  now: Date = new Date(),
  source: WeeklyRecap["source"] = "in-app"
): WeeklyRecap {
  const { weekKey, weekStart, weekEnd } = getIsoWeekKey(now);
  const inRange = (iso: string | null) => {
    if (!iso) return false;
    const key = parseEntryDateKey(iso);
    return key >= weekStart && key <= weekEnd;
  };

  const completed = mergeCompletedEvents(sessions, legacyHistory).filter((e) =>
    inRange(e.completedAt)
  );
  const totalStarted = sessions.filter(
    (s) => s.status === "STARTED" && inRange(s.startedAt ?? s.suggestedAt)
  ).length;
  const totalSkipped = sessions.filter(
    (s) => s.status === "SKIPPED" && inRange(s.skippedAt ?? s.suggestedAt)
  ).length;

  const catCounts = new Map<CategoryId, number>();
  const ideaCounts = new Map<string, { count: number; title: string; emoji: string }>();

  for (const item of completed) {
    catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
    const prev = ideaCounts.get(item.title);
    if (prev) {
      prev.count += 1;
    } else {
      ideaCounts.set(item.title, { count: 1, title: item.title, emoji: item.emoji });
    }
  }

  let topCategory: CategoryId | "none" = "none";
  let maxCatCount = 0;
  for (const [cat, count] of catCounts.entries()) {
    if (count > maxCatCount) {
      maxCatCount = count;
      topCategory = cat;
    }
  }

  let topIdeaTitle = "";
  let topIdeaEmoji = "";
  let maxIdeaCount = 0;
  for (const entry of ideaCounts.values()) {
    if (entry.count > maxIdeaCount) {
      maxIdeaCount = entry.count;
      topIdeaTitle = entry.title;
      topIdeaEmoji = entry.emoji;
    }
  }

  return {
    weekKey,
    weekStart,
    weekEnd,
    totalCompleted: completed.length,
    totalStarted,
    totalSkipped,
    topCategory,
    topIdeaTitle,
    topIdeaEmoji,
    streakAtRecap,
    completedTitles: completed.slice(0, 50).map((e) => e.title),
    generatedAt: now.toISOString(),
    source,
  };
}
