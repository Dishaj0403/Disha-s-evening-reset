import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  MAX_NOTE_LENGTH,
  MAX_TITLE_LENGTH,
  buildMonthCalendar,
  buildWeeklyRecap,
  canTransitionSession,
  computeEveningStreak,
  countIdeasByCategory,
  filterIdeasByPool,
  findMissingStarterIdeas,
  getCooldownStatus,
  isIdeaUnlocked,
  pickRandomIdeaFromPool,
  pickRandomIdeaWithRules,
  toLocalDateKey,
  validateNewIdea,
} from "../logic.ts";
import type { HistoryEntry, Idea, ResetSession, StarterIdea } from "../../types/reset.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedJsonPath = path.resolve(__dirname, "../../data/seedIdeas.json");
const seedData = JSON.parse(fs.readFileSync(seedJsonPath, "utf8")) as {
  categories: Array<{ id: string; label: string }>;
  ideas: StarterIdea[];
  bonusRewards: StarterIdea[];
};

describe("starter seed catalog & bonus rewards", () => {
  it("contains all 4 categories, 23 starter ideas, and 3 streak-locked bonus rewards", () => {
    assert.equal(seedData.categories.length, 4);
    assert.equal(seedData.ideas.length, 23);
    assert.equal(seedData.bonusRewards.length, 3);

    const uniqueIds = new Set([...seedData.ideas, ...seedData.bonusRewards].map((item) => item.id));
    assert.equal(uniqueIds.size, 26);

    const baking = seedData.bonusRewards.find((r) => r.id === "reward_baking");
    assert.ok(baking);
    assert.equal(baking.minStreakDays, 5);

    for (const item of seedData.ideas) {
      assert.ok(item.id.startsWith("seed_"));
      assert.ok(item.duration === "quick" || item.duration === "cozy");
      assert.ok(item.note.length > 0 && item.note.length <= MAX_NOTE_LENGTH);
    }

    const asIdeas: Idea[] = seedData.ideas.map((item) => ({
      ...item,
      minStreakDays: 0,
      cooldownDays: 3,
      isDefault: true,
      createdAt: "2026-12-29T00:00:00.000Z",
    }));
    const counts = countIdeasByCategory(asIdeas);
    assert.equal(counts.low_energy, 8);
    assert.equal(counts.creative, 8);
    assert.equal(counts.physical, 6);
    assert.equal(counts.uncategorized, 1);
    assert.equal(counts.all, 23);
  });
});

describe("validateNewIdea", () => {
  it("normalizes valid ideas including duration, note, streak lock, and cooldown", () => {
    const res = validateNewIdea({
      title: "  Make   matcha latte ",
      category: "low_energy",
      emoji: "🍵",
      duration: "quick",
      note: "  Use the cute strawberry mug  ",
      minStreakDays: 5,
      cooldownDays: 7,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.value.title, "Make matcha latte");
      assert.equal(res.value.duration, "quick");
      assert.equal(res.value.minStreakDays, 5);
      assert.equal(res.value.cooldownDays, 7);
    }
  });

  it("fills defaults when optional fields omitted", () => {
    const res = validateNewIdea({ title: "Origami", category: "creative" });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.value.duration, "any");
      assert.equal(res.value.minStreakDays, 0);
      assert.equal(res.value.cooldownDays, 3);
      assert.equal(res.value.note, "");
    }
  });

  it("rejects empty title, overlong title, overlong note, and invalid category", () => {
    assert.equal(validateNewIdea({ title: "   ", category: "creative" }).ok, false);
    assert.equal(
      validateNewIdea({ title: "x".repeat(MAX_TITLE_LENGTH + 1), category: "creative" }).ok,
      false
    );
    assert.equal(
      validateNewIdea({ title: "Paint", category: "creative", note: "n".repeat(MAX_NOTE_LENGTH + 1) }).ok,
      false
    );
    assert.equal(validateNewIdea({ title: "Nap", category: "nope" as Idea["category"] }).ok, false);
  });
});

describe("session lifecycle state machine", () => {
  it("allows valid flexible transitions and rejects invalid or terminal updates", () => {
    assert.equal(canTransitionSession("SUGGESTED", "STARTED"), true);
    assert.equal(canTransitionSession("SUGGESTED", "COMPLETED"), true);
    assert.equal(canTransitionSession("SUGGESTED", "SKIPPED"), true);
    assert.equal(canTransitionSession("STARTED", "COMPLETED"), true);
    assert.equal(canTransitionSession("STARTED", "SKIPPED"), true);

    assert.equal(canTransitionSession("STARTED", "SUGGESTED"), false);
    assert.equal(canTransitionSession("COMPLETED", "STARTED"), false);
    assert.equal(canTransitionSession("COMPLETED", "SKIPPED"), false);
    assert.equal(canTransitionSession("SKIPPED", "COMPLETED"), false);
    assert.equal(canTransitionSession("SKIPPED", "STARTED"), false);
  });
});

describe("streak locks & cooldowns", () => {
  const now = new Date("2026-12-30T10:00:00.000Z");
  const sample: Idea[] = [
    { id: "seed_reading", title: "Reading", category: "low_energy", emoji: "📖", duration: "cozy", note: "", minStreakDays: 0, cooldownDays: 3, isDefault: true, createdAt: "2026-12-20" },
    { id: "seed_cards", title: "Cards", category: "low_energy", emoji: "🃏", duration: "quick", note: "", minStreakDays: 0, cooldownDays: 3, isDefault: true, createdAt: "2026-12-20" },
    { id: "reward_baking", title: "Baking", category: "creative", emoji: "🧁", duration: "cozy", note: "", minStreakDays: 5, cooldownDays: 7, isDefault: true, createdAt: "2026-12-20" },
  ];

  it("checks permanent streak unlock via bestStreak", () => {
    assert.equal(isIdeaUnlocked(sample[2], 4), false);
    assert.equal(isIdeaUnlocked(sample[2], 5), true);
    assert.equal(isIdeaUnlocked(sample[2], 10), true);
  });

  it("excludes locked and resting ideas, then supports resting override", () => {
    const events = [
      { ideaId: "seed_reading", completedAt: "2026-12-29T10:00:00.000Z" },
      { ideaId: "seed_cards", completedAt: "2026-12-28T10:00:00.000Z" },
    ];
    assert.equal(getCooldownStatus(sample[0], events, now).onCooldown, true);
    assert.equal(getCooldownStatus(sample[0], events, new Date("2027-01-02T11:00:00.000Z")).onCooldown, false);

    const blocked = pickRandomIdeaWithRules(sample, "all", "all", [], events, 2, { now, rng: () => 0 });
    assert.equal(blocked.idea, null);
    assert.equal(blocked.lockedCount, 1);
    assert.equal(blocked.restingCount, 2);
    assert.ok(blocked.nextWakeAt);

    const override = pickRandomIdeaWithRules(sample, "all", "all", [], events, 2, {
      now,
      allowResting: true,
      rng: () => 0,
    });
    assert.ok(override.idea);
    assert.equal(override.usedRestingOverride, true);
  });

  it("keeps 'any' duration compatible with quick and cozy filters", () => {
    const withAny: Idea[] = [
      ...sample,
      { id: "c1", title: "Tea", category: "low_energy", emoji: "🍵", duration: "any", note: "", minStreakDays: 0, cooldownDays: 0, isDefault: false, createdAt: "2026-12-20" },
    ];
    assert.deepEqual(filterIdeasByPool(withAny, "low_energy", "quick").map((i) => i.id), ["seed_cards", "c1"]);
    const res = pickRandomIdeaFromPool(sample, "low_energy", "all", ["seed_reading"], () => 0);
    assert.equal(res?.idea.id, "seed_cards");
  });
});

describe("weekly recap, streak & calendar", () => {
  it("computes Mon-Sun weekly recap counts, top category, and top idea", () => {
    const now = new Date(2026, 11, 30, 12, 0, 0); // Wed Dec 30 2026 (week Dec 28 - Jan 3)
    const sessions: ResetSession[] = [
      {
        id: "s1",
        ideaId: "seed_crochet",
        title: "Crochet",
        category: "creative",
        emoji: "🧶",
        duration: "cozy",
        status: "COMPLETED",
        suggestedAt: new Date(2026, 11, 28, 19, 0, 0).toISOString(),
        startedAt: new Date(2026, 11, 28, 19, 5, 0).toISOString(),
        completedAt: new Date(2026, 11, 28, 19, 45, 0).toISOString(),
        skippedAt: null,
        updatedAt: new Date(2026, 11, 28, 19, 45, 0).toISOString(),
      },
      {
        id: "s2",
        ideaId: "seed_crochet",
        title: "Crochet",
        category: "creative",
        emoji: "🧶",
        duration: "cozy",
        status: "COMPLETED",
        suggestedAt: new Date(2026, 11, 29, 19, 0, 0).toISOString(),
        startedAt: null,
        completedAt: new Date(2026, 11, 29, 19, 30, 0).toISOString(),
        skippedAt: null,
        updatedAt: new Date(2026, 11, 29, 19, 30, 0).toISOString(),
      },
      {
        id: "s3",
        ideaId: "seed_running",
        title: "Running",
        category: "physical",
        emoji: "🏃‍♀️",
        duration: "cozy",
        status: "SKIPPED",
        suggestedAt: new Date(2026, 11, 29, 18, 0, 0).toISOString(),
        startedAt: null,
        completedAt: null,
        skippedAt: new Date(2026, 11, 29, 18, 1, 0).toISOString(),
        updatedAt: new Date(2026, 11, 29, 18, 1, 0).toISOString(),
      },
    ];
    const recap = buildWeeklyRecap(sessions, [], 2, now, "in-app");
    assert.equal(recap.weekStart, "2026-12-28");
    assert.equal(recap.totalCompleted, 2);
    assert.equal(recap.totalSkipped, 1);
    assert.equal(recap.topCategory, "creative");
    assert.equal(recap.topIdeaTitle, "Crochet");
  });

  it("finds missing starters while preserving custom ideas, and counts streak/calendar", () => {
    const existing = [
      ...seedData.ideas.filter((item) => item.id !== "seed_cards"),
      { id: "custom_1", title: "Bake", category: "creative" as const, emoji: "🍪" },
    ];
    assert.deepEqual(findMissingStarterIdeas(existing, seedData.ideas).map((m) => m.id), ["seed_cards"]);

    const now = new Date(2026, 11, 29, 19, 0, 0);
    const entries: HistoryEntry[] = [
      { id: "h1", ideaId: "seed_reading", title: "Reading", category: "low_energy", emoji: "📖", completedAt: new Date(2026, 11, 28, 20, 0, 0).toISOString() },
    ];
    assert.equal(computeEveningStreak(entries, now).current, 1);
    const cells = buildMonthCalendar(entries, 2026, 11, now);
    assert.equal(cells.find((c) => c.dateKey === toLocalDateKey(now))?.isToday, true);
  });
});
