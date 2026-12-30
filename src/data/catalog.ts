import seedData from "./seedIdeas.json";
import type {
  CategoryCounts,
  CategoryId,
  CategoryMeta,
  DurationMeta,
  DurationTag,
  Idea,
  StarterIdea,
} from "../types/reset";

export const SHARED_JAR_ID = "disha-main";
export const SEED_VERSION = 3;
export const DEFAULT_COOLDOWN_DAYS = 3;

export const CATEGORIES: CategoryMeta[] = seedData.categories as CategoryMeta[];

export const STARTER_IDEAS: StarterIdea[] = seedData.ideas as StarterIdea[];

export const BONUS_REWARDS: StarterIdea[] = seedData.bonusRewards as StarterIdea[];

export const ALL_SEED_IDEAS: StarterIdea[] = [...STARTER_IDEAS, ...BONUS_REWARDS];

export const COOLDOWN_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: "None" },
  { value: 2, label: "2d" },
  { value: 3, label: "3d" },
  { value: 5, label: "5d" },
  { value: 7, label: "7d" },
];

export const STREAK_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: "Open" },
  { value: 3, label: "3d" },
  { value: 5, label: "5d" },
  { value: 7, label: "7d" },
];

export const DURATION_OPTIONS: DurationMeta[] = [
  { id: "quick", label: "Quick · 15m", shortLabel: "15m", emoji: "⚡" },
  { id: "cozy", label: "Cozy · 30m+", shortLabel: "30m+", emoji: "🫖" },
  { id: "any", label: "Any time", shortLabel: "Anytime", emoji: "🎀" },
];

export const DURATION_MAP: Record<DurationTag, DurationMeta> = DURATION_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DurationTag, DurationMeta>
);

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>
);

export const EMPTY_COUNTS: CategoryCounts = {
  all: 0,
  low_energy: 0,
  creative: 0,
  physical: 0,
  uncategorized: 0,
};

export function countIdeas(ideas: Idea[]): CategoryCounts {
  const counts: CategoryCounts = { ...EMPTY_COUNTS, all: ideas.length };
  for (const idea of ideas) {
    if (idea.category in counts) {
      counts[idea.category] += 1;
    }
  }
  return counts;
}
