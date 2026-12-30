/**
 * Standalone Sunday Weekly Recap generator for Disha's Evening Reset.
 * Runs inside GitHub Actions on Sundays at 20:00 IST (zero Blaze billing required)
 * using the Firestore REST API validated by `firestore.rules`.
 *
 * Usage:
 *   node scripts/generate-sunday-recap.mjs
 *   node scripts/generate-sunday-recap.mjs --dry-run
 */

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "disha-s-evening-reset";
const JAR_ID = "disha-main";
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/jars/${JAR_ID}`;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DRY_RUN = process.argv.includes("--dry-run");

function getIstDateParts(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(), // 0=Sun..6=Sat
  };
}

function toKeyFromUtcDate(d) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function getIsoWeekInfo(now = new Date()) {
  const { year, month, day, weekday } = getIstDateParts(now);
  const localUtc = new Date(Date.UTC(year, month, day));
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(localUtc.getTime() + diffToMonday * DAY_MS);
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  const thursday = new Date(monday.getTime() + 3 * DAY_MS);
  const firstJan = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((thursday.getTime() - firstJan.getTime()) / DAY_MS + 1) / 7);
  return {
    weekKey: `${thursday.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`,
    weekStart: toKeyFromUtcDate(monday),
    weekEnd: toKeyFromUtcDate(sunday),
  };
}

function readStringField(fields, name, fallback = "") {
  return fields?.[name]?.stringValue ?? fallback;
}

function readTimestampField(fields, name) {
  return fields?.[name]?.timestampValue ?? null;
}

function readIntField(fields, name, fallback = 0) {
  const raw = fields?.[name]?.integerValue;
  const num = Number(raw);
  return Number.isFinite(num) ? Math.floor(num) : fallback;
}

function isoToIstDateKey(iso) {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const shifted = new Date(ms + IST_OFFSET_MS);
  return toKeyFromUtcDate(shifted);
}

async function fetchCollection(subcollection) {
  const url = `${BASE_URL}/${subcollection}?pageSize=300`;
  const res = await fetch(url);
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Failed to read ${subcollection}: HTTP ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data.documents) ? data.documents : [];
}

async function fetchJarMeta() {
  const res = await fetch(BASE_URL);
  if (!res.ok) return { bestStreak: 0 };
  const data = await res.json();
  return { bestStreak: readIntField(data.fields, "bestStreak", 0) };
}

function computeStreak(completedIsos, now = new Date()) {
  const daySet = new Set(completedIsos.map(isoToIstDateKey).filter(Boolean));
  if (daySet.size === 0) return 0;

  const { year, month, day } = getIstDateParts(now);
  let cursor = new Date(Date.UTC(year, month, day));
  if (!daySet.has(toKeyFromUtcDate(cursor))) {
    cursor = new Date(cursor.getTime() - DAY_MS);
  }
  let streak = 0;
  while (daySet.has(toKeyFromUtcDate(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }
  return streak;
}

async function main() {
  const now = new Date();
  const { weekKey, weekStart, weekEnd } = getIsoWeekInfo(now);
  const [jarMeta, sessionDocs, historyDocs] = await Promise.all([
    fetchJarMeta(),
    fetchCollection("sessions"),
    fetchCollection("history"),
  ]);

  const inWeek = (iso) => {
    const key = isoToIstDateKey(iso);
    return key >= weekStart && key <= weekEnd;
  };

  const completedAllIsos = [];
  const completedInWeek = [];
  let totalStarted = 0;
  let totalSkipped = 0;

  for (const doc of sessionDocs) {
    const f = doc.fields || {};
    const status = readStringField(f, "status");
    const suggestedAt = readTimestampField(f, "suggestedAt");
    const startedAt = readTimestampField(f, "startedAt");
    const completedAt = readTimestampField(f, "completedAt");
    const skippedAt = readTimestampField(f, "skippedAt");

    if (status === "COMPLETED" && completedAt) {
      completedAllIsos.push(completedAt);
      if (inWeek(completedAt)) {
        completedInWeek.push({
          title: readStringField(f, "title"),
          category: readStringField(f, "category"),
          emoji: readStringField(f, "emoji", "✨"),
        });
      }
    } else if (status === "STARTED" && inWeek(startedAt || suggestedAt)) {
      totalStarted += 1;
    } else if (status === "SKIPPED" && inWeek(skippedAt || suggestedAt)) {
      totalSkipped += 1;
    }
  }

  for (const doc of historyDocs) {
    const f = doc.fields || {};
    const completedAt = readTimestampField(f, "completedAt");
    if (completedAt) {
      completedAllIsos.push(completedAt);
      if (inWeek(completedAt)) {
        completedInWeek.push({
          title: readStringField(f, "title"),
          category: readStringField(f, "category"),
          emoji: readStringField(f, "emoji", "✨"),
        });
      }
    }
  }

  const catCounts = new Map();
  const ideaCounts = new Map();
  for (const item of completedInWeek) {
    if (["low_energy", "creative", "physical", "uncategorized"].includes(item.category)) {
      catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
    }
    const prev = ideaCounts.get(item.title);
    if (prev) prev.count += 1;
    else ideaCounts.set(item.title, { count: 1, title: item.title, emoji: item.emoji });
  }

  let topCategory = "none";
  let maxCat = 0;
  for (const [cat, count] of catCounts.entries()) {
    if (count > maxCat) {
      maxCat = count;
      topCategory = cat;
    }
  }

  let topIdeaTitle = "";
  let topIdeaEmoji = "";
  let maxIdea = 0;
  for (const entry of ideaCounts.values()) {
    if (entry.count > maxIdea) {
      maxIdea = entry.count;
      topIdeaTitle = entry.title;
      topIdeaEmoji = entry.emoji;
    }
  }

  const streakAtRecap = computeStreak(completedAllIsos, now);
  const completedTitles = completedInWeek.slice(0, 50).map((e) => e.title);

  const summary = {
    weekKey,
    weekStart,
    weekEnd,
    totalCompleted: completedInWeek.length,
    totalStarted,
    totalSkipped,
    topCategory,
    topIdeaTitle,
    topIdeaEmoji,
    streakAtRecap,
    bestStreakSeen: jarMeta.bestStreak,
    completedTitles,
    source: "github-actions",
  };

  console.log("Computed Sunday Weekly Recap:", JSON.stringify(summary, null, 2));

  if (DRY_RUN) {
    console.log("Dry run complete — no write sent to Firestore.");
    return;
  }

  const payload = {
    fields: {
      weekKey: { stringValue: weekKey },
      weekStart: { stringValue: weekStart },
      weekEnd: { stringValue: weekEnd },
      totalCompleted: { integerValue: String(completedInWeek.length) },
      totalStarted: { integerValue: String(totalStarted) },
      totalSkipped: { integerValue: String(totalSkipped) },
      topCategory: { stringValue: topCategory },
      topIdeaTitle: { stringValue: topIdeaTitle.slice(0, 80) },
      topIdeaEmoji: { stringValue: topIdeaEmoji.slice(0, 12) },
      streakAtRecap: { integerValue: String(streakAtRecap) },
      completedTitles: {
        arrayValue: {
          values: completedTitles.map((t) => ({ stringValue: t.slice(0, 80) })),
        },
      },
      generatedAt: { timestampValue: now.toISOString() },
      source: { stringValue: "github-actions" },
    },
  };

  const writeUrl = `${BASE_URL}/recaps/${encodeURIComponent(weekKey)}`;
  const writeRes = await fetch(writeUrl, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!writeRes.ok) {
    const body = await writeRes.text();
    throw new Error(`Failed to write recap ${weekKey}: HTTP ${writeRes.status} — ${body}`);
  }

  console.log(`Saved Sunday Weekly Recap ${weekKey} to Firestore!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
