import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import {
  ALL_SEED_IDEAS,
  BONUS_REWARDS,
  DEFAULT_COOLDOWN_DAYS,
  SEED_VERSION,
  SHARED_JAR_ID,
  STARTER_IDEAS,
  countIdeas,
} from "../data/catalog";
import type {
  CategoryId,
  CreateIdeaPayload,
  DurationTag,
  HistoryEntry,
  Idea,
  IdeasSnapshot,
  JarMeta,
  ResetSession,
  SessionStatus,
  WeeklyRecap,
} from "../types/reset";
import { requireDb } from "./firebase";
import {
  canTransitionSession,
  findMissingStarterIdeas,
  isDurationTag,
  isSessionStatus,
  validateNewIdea,
} from "./logic";

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === "string") return value;
  return new Date().toISOString();
}

function toNullableIsoString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return toIsoString(value);
}

function safeNonNegInt(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

function friendlyFirestoreError(error: unknown, fallback: string): string {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  switch (code) {
    case "permission-denied":
      return "Firestore rules rejected that transition or request.";
    case "unavailable":
      return "Offline right now — changes will sync automatically when you're back online.";
    case "resource-exhausted":
      return "Daily free-tier quota reached. Please try again shortly.";
    default:
      return error instanceof Error && error.message ? error.message : fallback;
  }
}

function jarRef() {
  return doc(requireDb(), "jars", SHARED_JAR_ID);
}

function ideasCollectionRef() {
  return collection(requireDb(), "jars", SHARED_JAR_ID, "ideas");
}

function historyCollectionRef() {
  return collection(requireDb(), "jars", SHARED_JAR_ID, "history");
}

function sessionsCollectionRef() {
  return collection(requireDb(), "jars", SHARED_JAR_ID, "sessions");
}

function recapsCollectionRef() {
  return collection(requireDb(), "jars", SHARED_JAR_ID, "recaps");
}

/**
 * Ensures `jars/disha-main` is seeded once with all 23 starter ideas + 3 bonus rewards.
 * If the jar already exists at `seedVersion < 3`, idempotently adds only the new
 * `reward_*` slips without resurrecting any deleted starter ideas or touching custom slips.
 */
export async function ensureJarSeeded(): Promise<{ seeded: boolean; rewardsAdded: boolean }> {
  const db = requireDb();
  const rootRef = jarRef();

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(rootRef);
      const baseMs = Date.now() - ALL_SEED_IDEAS.length * 1000;

      if (!snap.exists()) {
        tx.set(rootRef, {
          initializedAt: serverTimestamp(),
          seedVersion: SEED_VERSION,
          updatedAt: serverTimestamp(),
          bestStreak: 0,
        });

        ALL_SEED_IDEAS.forEach((starter, idx) => {
          const ideaRef = doc(db, "jars", SHARED_JAR_ID, "ideas", starter.id);
          tx.set(ideaRef, {
            title: starter.title,
            category: starter.category,
            emoji: starter.emoji,
            duration: starter.duration,
            note: starter.note,
            minStreakDays: starter.minStreakDays ?? 0,
            cooldownDays: starter.cooldownDays ?? DEFAULT_COOLDOWN_DAYS,
            isDefault: true,
            createdAt: Timestamp.fromMillis(baseMs + idx * 1000),
          });
        });

        return { seeded: true, rewardsAdded: true };
      }

      const data = snap.data();
      const currentVersion = safeNonNegInt(data.seedVersion, 1);
      if (currentVersion >= SEED_VERSION) {
        return { seeded: false, rewardsAdded: false };
      }

      const existingBest = safeNonNegInt(data.bestStreak, 0);
      const rewardSnaps = await Promise.all(
        BONUS_REWARDS.map((reward) =>
          tx.get(doc(db, "jars", SHARED_JAR_ID, "ideas", reward.id))
        )
      );

      let addedAny = false;
      rewardSnaps.forEach((rewardSnap, idx) => {
        if (!rewardSnap.exists()) {
          const reward = BONUS_REWARDS[idx];
          tx.set(doc(db, "jars", SHARED_JAR_ID, "ideas", reward.id), {
            title: reward.title,
            category: reward.category,
            emoji: reward.emoji,
            duration: reward.duration,
            note: reward.note,
            minStreakDays: reward.minStreakDays ?? 0,
            cooldownDays: reward.cooldownDays ?? DEFAULT_COOLDOWN_DAYS,
            isDefault: true,
            createdAt: Timestamp.fromMillis(Date.now() - (BONUS_REWARDS.length - idx) * 1000),
          });
          addedAny = true;
        }
      });

      tx.update(rootRef, {
        seedVersion: SEED_VERSION,
        bestStreak: existingBest,
        updatedAt: serverTimestamp(),
      });

      return { seeded: false, rewardsAdded: addedAny };
    });
  } catch (error) {
    throw new Error(
      friendlyFirestoreError(error, "Couldn't set up your shared evening jar right now.")
    );
  }
}

export function subscribeToJarMeta(
  onData: (meta: JarMeta) => void,
  onError: (message: string) => void
): Unsubscribe {
  return onSnapshot(
    jarRef(),
    (snap) => {
      if (!snap.exists()) {
        onData({ seedVersion: SEED_VERSION, bestStreak: 0 });
        return;
      }
      const data = snap.data();
      onData({
        seedVersion: safeNonNegInt(data.seedVersion, 1),
        bestStreak: safeNonNegInt(data.bestStreak, 0),
      });
    },
    (error) => {
      onError(friendlyFirestoreError(error, "Couldn't sync your streak progress right now."));
    }
  );
}

export async function updateBestStreak(candidateStreak: number): Promise<number> {
  const safeCandidate = Math.max(0, Math.floor(candidateStreak));
  const db = requireDb();
  const rootRef = jarRef();

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(rootRef);
      if (!snap.exists()) return safeCandidate;
      const currentBest = safeNonNegInt(snap.data().bestStreak, 0);
      if (safeCandidate <= currentBest) return currentBest;
      tx.update(rootRef, {
        bestStreak: safeCandidate,
        updatedAt: serverTimestamp(),
      });
      return safeCandidate;
    });
  } catch {
    return safeCandidate;
  }
}

export function subscribeToIdeas(
  onData: (snapshot: IdeasSnapshot) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(ideasCollectionRef(), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      const ideas: Idea[] = snap.docs.map((docSnap) => {
        const data = docSnap.data();
        const duration: DurationTag = isDurationTag(data.duration) ? data.duration : "any";
        return {
          id: docSnap.id,
          title: String(data.title ?? ""),
          category: data.category as CategoryId,
          emoji: String(data.emoji ?? "✨"),
          duration,
          note: typeof data.note === "string" ? data.note : "",
          minStreakDays: safeNonNegInt(data.minStreakDays, 0),
          cooldownDays:
            data.cooldownDays === undefined
              ? DEFAULT_COOLDOWN_DAYS
              : safeNonNegInt(data.cooldownDays, DEFAULT_COOLDOWN_DAYS),
          isDefault: Boolean(data.isDefault),
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData({ ideas, counts: countIdeas(ideas) });
    },
    (error) => {
      onError(friendlyFirestoreError(error, "Couldn't sync your evening ideas right now."));
    }
  );
}

export function subscribeToHistory(
  limitCount: number,
  onData: (entries: HistoryEntry[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    historyCollectionRef(),
    orderBy("completedAt", "desc"),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      const entries: HistoryEntry[] = snap.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ideaId: String(data.ideaId ?? ""),
          title: String(data.title ?? ""),
          category: data.category as CategoryId,
          emoji: String(data.emoji ?? "✨"),
          completedAt: toIsoString(data.completedAt),
          source: "legacy",
        };
      });
      onData(entries);
    },
    (error) => {
      onError(friendlyFirestoreError(error, "Couldn't load your legacy evening logs."));
    }
  );
}

export function subscribeToSessions(
  limitCount: number,
  onData: (sessions: ResetSession[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    sessionsCollectionRef(),
    orderBy("suggestedAt", "desc"),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sessions: ResetSession[] = snap.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ideaId: String(data.ideaId ?? ""),
          title: String(data.title ?? ""),
          category: data.category as CategoryId,
          emoji: String(data.emoji ?? "✨"),
          duration: isDurationTag(data.duration) ? data.duration : "any",
          status: isSessionStatus(data.status) ? data.status : "SUGGESTED",
          suggestedAt: toIsoString(data.suggestedAt),
          startedAt: toNullableIsoString(data.startedAt),
          completedAt: toNullableIsoString(data.completedAt),
          skippedAt: toNullableIsoString(data.skippedAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      onData(sessions);
    },
    (error) => {
      onError(friendlyFirestoreError(error, "Couldn't sync your reset sessions right now."));
    }
  );
}

export function subscribeToRecaps(
  limitCount: number,
  onData: (recaps: WeeklyRecap[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    recapsCollectionRef(),
    orderBy("weekKey", "desc"),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      const recaps: WeeklyRecap[] = snap.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          weekKey: String(data.weekKey ?? docSnap.id),
          weekStart: String(data.weekStart ?? ""),
          weekEnd: String(data.weekEnd ?? ""),
          totalCompleted: safeNonNegInt(data.totalCompleted, 0),
          totalStarted: safeNonNegInt(data.totalStarted, 0),
          totalSkipped: safeNonNegInt(data.totalSkipped, 0),
          topCategory: (data.topCategory as CategoryId | "none") ?? "none",
          topIdeaTitle: String(data.topIdeaTitle ?? ""),
          topIdeaEmoji: String(data.topIdeaEmoji ?? ""),
          streakAtRecap: safeNonNegInt(data.streakAtRecap, 0),
          completedTitles: Array.isArray(data.completedTitles)
            ? data.completedTitles.map(String)
            : [],
          generatedAt: toIsoString(data.generatedAt),
          source: data.source === "github-actions" ? "github-actions" : "in-app",
        };
      });
      onData(recaps);
    },
    (error) => {
      onError(friendlyFirestoreError(error, "Couldn't load your Sunday recaps right now."));
    }
  );
}

export async function createSuggestedSession(idea: Idea): Promise<ResetSession> {
  try {
    const docRef = await addDoc(sessionsCollectionRef(), {
      ideaId: idea.id,
      title: idea.title,
      category: idea.category,
      emoji: idea.emoji,
      duration: idea.duration,
      status: "SUGGESTED",
      suggestedAt: serverTimestamp(),
      startedAt: null,
      completedAt: null,
      skippedAt: null,
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id: docRef.id,
      ideaId: idea.id,
      title: idea.title,
      category: idea.category,
      emoji: idea.emoji,
      duration: idea.duration,
      status: "SUGGESTED",
      suggestedAt: nowIso,
      startedAt: null,
      completedAt: null,
      skippedAt: null,
      updatedAt: nowIso,
    };
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't start that evening suggestion."));
  }
}

export async function transitionSession(
  session: ResetSession,
  nextStatus: SessionStatus
): Promise<ResetSession> {
  if (!canTransitionSession(session.status, nextStatus)) {
    throw new Error(
      `Invalid reset transition: ${session.status} → ${nextStatus} is not allowed.`
    );
  }

  const ref = doc(requireDb(), "jars", SHARED_JAR_ID, "sessions", session.id);
  const patch: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };

  if (nextStatus === "STARTED") {
    patch.startedAt = serverTimestamp();
    patch.completedAt = null;
    patch.skippedAt = null;
  } else if (nextStatus === "COMPLETED") {
    patch.completedAt = serverTimestamp();
    patch.skippedAt = null;
    if (session.status === "SUGGESTED") {
      patch.startedAt = null;
    }
  } else if (nextStatus === "SKIPPED") {
    patch.skippedAt = serverTimestamp();
    patch.completedAt = null;
    if (session.status === "SUGGESTED") {
      patch.startedAt = null;
    }
  }

  try {
    await updateDoc(ref, patch);
    const nowIso = new Date().toISOString();
    return {
      ...session,
      status: nextStatus,
      startedAt: nextStatus === "STARTED" ? nowIso : session.startedAt,
      completedAt: nextStatus === "COMPLETED" ? nowIso : session.completedAt,
      skippedAt: nextStatus === "SKIPPED" ? nowIso : session.skippedAt,
      updatedAt: nowIso,
    };
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't update that reset session."));
  }
}

export async function saveWeeklyRecap(recap: WeeklyRecap): Promise<void> {
  try {
    await setDoc(doc(requireDb(), "jars", SHARED_JAR_ID, "recaps", recap.weekKey), {
      weekKey: recap.weekKey,
      weekStart: recap.weekStart,
      weekEnd: recap.weekEnd,
      totalCompleted: recap.totalCompleted,
      totalStarted: recap.totalStarted,
      totalSkipped: recap.totalSkipped,
      topCategory: recap.topCategory,
      topIdeaTitle: recap.topIdeaTitle,
      topIdeaEmoji: recap.topIdeaEmoji,
      streakAtRecap: recap.streakAtRecap,
      completedTitles: recap.completedTitles.slice(0, 50),
      generatedAt: serverTimestamp(),
      source: recap.source,
    });
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't save the weekly recap postcard."));
  }
}

export async function createIdea(payload: CreateIdeaPayload): Promise<Idea> {
  const parsed = validateNewIdea(payload);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }

  try {
    const docRef = await addDoc(ideasCollectionRef(), {
      title: parsed.value.title,
      category: parsed.value.category,
      emoji: parsed.value.emoji,
      duration: parsed.value.duration,
      note: parsed.value.note,
      minStreakDays: parsed.value.minStreakDays,
      cooldownDays: parsed.value.cooldownDays,
      isDefault: false,
      createdAt: serverTimestamp(),
    });

    return {
      id: docRef.id,
      title: parsed.value.title,
      category: parsed.value.category,
      emoji: parsed.value.emoji,
      duration: parsed.value.duration,
      note: parsed.value.note,
      minStreakDays: parsed.value.minStreakDays,
      cooldownDays: parsed.value.cooldownDays,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't save your new idea right now."));
  }
}

export async function updateIdea(
  existing: Idea,
  payload: CreateIdeaPayload
): Promise<Idea> {
  const parsed = validateNewIdea(payload);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }

  try {
    const ref = doc(requireDb(), "jars", SHARED_JAR_ID, "ideas", existing.id);
    await updateDoc(ref, {
      title: parsed.value.title,
      category: parsed.value.category,
      emoji: parsed.value.emoji,
      duration: parsed.value.duration,
      note: parsed.value.note,
      minStreakDays: parsed.value.minStreakDays,
      cooldownDays: parsed.value.cooldownDays,
      isDefault: existing.isDefault,
    });

    return {
      ...existing,
      title: parsed.value.title,
      category: parsed.value.category,
      emoji: parsed.value.emoji,
      duration: parsed.value.duration,
      note: parsed.value.note,
      minStreakDays: parsed.value.minStreakDays,
      cooldownDays: parsed.value.cooldownDays,
    };
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't update that idea right now."));
  }
}

export async function deleteIdea(ideaId: string): Promise<void> {
  const trimmed = ideaId.trim();
  if (!trimmed) throw new Error("Invalid idea reference.");

  try {
    await deleteDoc(doc(requireDb(), "jars", SHARED_JAR_ID, "ideas", trimmed));
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't remove that idea right now."));
  }
}

export async function deleteHistoryEntry(historyId: string): Promise<void> {
  const trimmed = historyId.trim();
  if (!trimmed) return;

  try {
    await deleteDoc(doc(requireDb(), "jars", SHARED_JAR_ID, "history", trimmed));
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't remove that log entry right now."));
  }
}

/**
 * Restores only missing starter ideas + bonus rewards using deterministic IDs.
 * Existing starter ideas (even edited ones) and custom ideas are never overwritten.
 */
export async function restoreMissingStarterIdeas(
  currentIdeas: Idea[]
): Promise<{ restored: number }> {
  const missing = findMissingStarterIdeas(currentIdeas, [...STARTER_IDEAS, ...BONUS_REWARDS]);
  if (missing.length === 0) {
    return { restored: 0 };
  }

  try {
    const db = requireDb();
    const batch = writeBatch(db);
    const baseMs = Date.now() - missing.length * 1000;

    missing.forEach((starter, idx) => {
      const ref = doc(db, "jars", SHARED_JAR_ID, "ideas", starter.id);
      batch.set(ref, {
        title: starter.title,
        category: starter.category,
        emoji: starter.emoji,
        duration: starter.duration,
        note: starter.note,
        minStreakDays: starter.minStreakDays ?? 0,
        cooldownDays: starter.cooldownDays ?? DEFAULT_COOLDOWN_DAYS,
        isDefault: true,
        createdAt: Timestamp.fromMillis(baseMs + idx * 1000),
      });
    });

    await batch.commit();
    return { restored: missing.length };
  } catch (error) {
    throw new Error(friendlyFirestoreError(error, "Couldn't restore missing starter ideas."));
  }
}
