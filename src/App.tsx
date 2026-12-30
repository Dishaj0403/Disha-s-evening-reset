import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddIdeaModal } from "./components/AddIdeaModal";
import { CategoryPills } from "./components/CategoryPills";
import { Header, type SyncStatus } from "./components/Header";
import { IdeasDrawer } from "./components/IdeasDrawer";
import { IdeaStage } from "./components/IdeaStage";
import { RecentLog } from "./components/RecentLog";
import { RewardChest } from "./components/RewardChest";
import { SparkleBurst } from "./components/SparkleBurst";
import { WeeklyRecapCard } from "./components/WeeklyRecapCard";
import {
  ALL_SEED_IDEAS,
  DEFAULT_COOLDOWN_DAYS,
  countIdeas,
} from "./data/catalog";
import {
  createIdea,
  createSuggestedSession,
  deleteHistoryEntry,
  deleteIdea,
  ensureJarSeeded,
  restoreMissingStarterIdeas,
  saveWeeklyRecap,
  subscribeToHistory,
  subscribeToIdeas,
  subscribeToJarMeta,
  subscribeToRecaps,
  subscribeToSessions,
  transitionSession,
  updateBestStreak,
  updateIdea,
} from "./services/eveningResetService";
import { isFirebaseConfigured } from "./services/firebase";
import {
  buildWeeklyRecap,
  computeEveningStreak,
  isIdeaUnlocked,
  mergeCompletedEvents,
  pickRandomIdeaWithRules,
} from "./services/logic";
import type {
  CategoryCounts,
  CategoryFilter,
  CreateIdeaPayload,
  DurationFilter,
  HistoryEntry,
  Idea,
  ResetSession,
  WeeklyRecap,
} from "./types/reset";

function buildStarterSnapshot(): Idea[] {
  const baseMs = Date.now() - ALL_SEED_IDEAS.length * 1000;
  return ALL_SEED_IDEAS.map((item, idx) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    emoji: item.emoji,
    duration: item.duration,
    note: item.note,
    minStreakDays: item.minStreakDays ?? 0,
    cooldownDays: item.cooldownDays ?? DEFAULT_COOLDOWN_DAYS,
    isDefault: true,
    createdAt: new Date(baseMs + idx * 1000).toISOString(),
  })).reverse();
}

const INITIAL_IDEAS = buildStarterSnapshot();
const INITIAL_COUNTS = countIdeas(INITIAL_IDEAS);

export default function App() {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isFirebaseConfigured ? "connecting" : "offline"
  );
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [ideas, setIdeas] = useState<Idea[]>(INITIAL_IDEAS);
  const [counts, setCounts] = useState<CategoryCounts>(INITIAL_COUNTS);
  const [legacyHistory, setLegacyHistory] = useState<HistoryEntry[]>([]);
  const [sessions, setSessions] = useState<ResetSession[]>([]);
  const [recaps, setRecaps] = useState<WeeklyRecap[]>([]);
  const [bestStreak, setBestStreak] = useState(0);

  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [selectedDuration, setSelectedDuration] = useState<DurationFilter>("all");
  const [currentIdea, setCurrentIdea] = useState<Idea | null>(null);
  const [activeSession, setActiveSession] = useState<ResetSession | null>(null);
  const [revealKey, setRevealKey] = useState(0);
  const [seenByPool, setSeenByPool] = useState<Record<string, string[]>>({});
  const [cycled, setCycled] = useState(false);
  const [usedRestingOverride, setUsedRestingOverride] = useState(false);

  const [loadingPick, setLoadingPick] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [savingRecap, setSavingRecap] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<Idea | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const restoredSessionRef = useRef(false);

  const poolKey = `${selectedCategory}__${selectedDuration}`;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setSyncStatus("offline");
      setSyncMessage("Add VITE_FIREBASE_* keys in .env.local to enable cloud sync.");
      return;
    }

    let cancelled = false;
    const unsubs: Array<() => void> = [];

    (async () => {
      try {
        const { seeded, rewardsAdded } = await ensureJarSeeded();
        if (cancelled) return;
        if (seeded) {
          showToast("Welcome Disha! Folded 23 starter slips + 3 streak rewards 🎁");
        } else if (rewardsAdded) {
          showToast("Added 3 new streak-locked reward slips to your chest! 🎁");
        }

        unsubs.push(
          subscribeToJarMeta(
            (meta) => {
              if (!cancelled) setBestStreak(meta.bestStreak);
            },
            (msg) => {
              if (!cancelled) setSyncMessage(msg);
            }
          )
        );

        unsubs.push(
          subscribeToIdeas(
            (snapshot) => {
              if (cancelled) return;
              setIdeas(snapshot.ideas);
              setCounts(snapshot.counts);
              setSyncStatus("synced");
              setSyncMessage(null);
              setCurrentIdea((prev) => {
                if (!prev) return null;
                return snapshot.ideas.find((item) => item.id === prev.id) ?? null;
              });
            },
            (msg) => {
              if (!cancelled) {
                setSyncStatus("offline");
                setSyncMessage(msg);
              }
            }
          )
        );

        unsubs.push(
          subscribeToSessions(
            150,
            (nextSessions) => {
              if (cancelled) return;
              setSessions(nextSessions);
            },
            (msg) => {
              if (!cancelled) setSyncMessage(msg);
            }
          )
        );

        unsubs.push(
          subscribeToHistory(
            100,
            (entries) => {
              if (!cancelled) setLegacyHistory(entries);
            },
            (msg) => {
              if (!cancelled) setSyncMessage(msg);
            }
          )
        );

        unsubs.push(
          subscribeToRecaps(
            8,
            (nextRecaps) => {
              if (!cancelled) setRecaps(nextRecaps);
            },
            (msg) => {
              if (!cancelled) setSyncMessage(msg);
            }
          )
        );
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Couldn't connect to cloud sync right now.";
        setSyncStatus("offline");
        setSyncMessage(message);
      }
    })();

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [showToast]);

  const completedEvents = useMemo(
    () => mergeCompletedEvents(sessions, legacyHistory),
    [sessions, legacyHistory]
  );

  const streakInfo = useMemo(
    () => computeEveningStreak(completedEvents),
    [completedEvents]
  );

  const effectiveBestStreak = Math.max(bestStreak, streakInfo.current);

  // Sync bestStreak upward if completedEvents (including legacy logs) already exceed stored bestStreak
  useEffect(() => {
    if (syncStatus === "synced" && streakInfo.current > bestStreak) {
      updateBestStreak(streakInfo.current).catch(() => undefined);
    }
  }, [syncStatus, streakInfo.current, bestStreak]);

  // Restore latest active SUGGESTED / STARTED session once on initial load
  useEffect(() => {
    if (restoredSessionRef.current || sessions.length === 0 || ideas.length === 0) return;
    const latestActive = sessions.find(
      (s) => s.status === "STARTED" || s.status === "SUGGESTED"
    );
    if (latestActive) {
      const matchingIdea = ideas.find((i) => i.id === latestActive.ideaId);
      if (matchingIdea) {
        setActiveSession(latestActive);
        setCurrentIdea(matchingIdea);
        setRevealKey((k) => k + 1);
      }
    }
    restoredSessionRef.current = true;
  }, [sessions, ideas]);

  const poolSummary = useMemo(
    () =>
      pickRandomIdeaWithRules(
        ideas,
        selectedCategory,
        selectedDuration,
        [],
        completedEvents,
        effectiveBestStreak
      ),
    [ideas, selectedCategory, selectedDuration, completedEvents, effectiveBestStreak]
  );

  const liveWeeklyRecap = useMemo(
    () => buildWeeklyRecap(sessions, legacyHistory, streakInfo.current, new Date(), "in-app"),
    [sessions, legacyHistory, streakInfo.current]
  );

  const latestRecap = useMemo(
    () => recaps.find((r) => r.weekKey === liveWeeklyRecap.weekKey) ?? recaps[0] ?? null,
    [recaps, liveWeeklyRecap.weekKey]
  );

  const handleSelectCategory = useCallback(
    (category: CategoryFilter) => {
      setSelectedCategory(category);
      setCycled(false);
      setUsedRestingOverride(false);
      setCurrentIdea((prev) => {
        if (!prev) return null;
        if (activeSession?.status === "STARTED") return prev;
        const matchesCat = category === "all" || prev.category === category;
        const matchesDur =
          selectedDuration === "all" ||
          prev.duration === selectedDuration ||
          prev.duration === "any";
        return matchesCat && matchesDur ? prev : null;
      });
    },
    [selectedDuration, activeSession?.status]
  );

  const handleSelectDuration = useCallback(
    (duration: DurationFilter) => {
      setSelectedDuration(duration);
      setCycled(false);
      setUsedRestingOverride(false);
      setCurrentIdea((prev) => {
        if (!prev) return null;
        if (activeSession?.status === "STARTED") return prev;
        const matchesCat = selectedCategory === "all" || prev.category === selectedCategory;
        const matchesDur =
          duration === "all" || prev.duration === duration || prev.duration === "any";
        return matchesCat && matchesDur ? prev : null;
      });
    },
    [selectedCategory, activeSession?.status]
  );

  const pickAndSuggest = useCallback(
    async (allowResting = false, extraExcludeId?: string) => {
      const seen = seenByPool[poolKey] ?? [];
      const exclude = extraExcludeId ? Array.from(new Set([...seen, extraExcludeId])) : seen;
      const result = pickRandomIdeaWithRules(
        ideas,
        selectedCategory,
        selectedDuration,
        exclude,
        completedEvents,
        effectiveBestStreak,
        { allowResting }
      );

      if (!result.idea) {
        setCurrentIdea(null);
        setActiveSession(null);
        if (result.restingCount > 0) {
          showToast("All matching slips are resting — wake one early anytime!");
        } else {
          showToast("No unlocked slips match that filter yet!");
        }
        return;
      }

      const nextIdea = result.idea;
      setCurrentIdea(nextIdea);
      setRevealKey((k) => k + 1);
      setCycled(result.cycled);
      setUsedRestingOverride(result.usedRestingOverride);
      setSeenByPool((prev) => ({
        ...prev,
        [poolKey]: result.cycled
          ? [nextIdea.id]
          : Array.from(new Set([...(prev[poolKey] ?? []), nextIdea.id])),
      }));

      try {
        const session = await createSuggestedSession(nextIdea);
        setActiveSession(session);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Couldn't create suggestion session.");
      }

      if (result.cycled && !result.usedRestingOverride) {
        showToast("You saw them all — starting a fresh round!");
      }
    },
    [ideas, poolKey, selectedCategory, selectedDuration, seenByPool, completedEvents, effectiveBestStreak, showToast]
  );

  const handlePick = useCallback(
    async (allowResting = false) => {
      setLoadingPick(true);
      try {
        await pickAndSuggest(allowResting);
      } finally {
        setLoadingPick(false);
      }
    },
    [pickAndSuggest]
  );

  const handleSkipAndPick = useCallback(async () => {
    setLoadingPick(true);
    try {
      const skippedIdeaId = currentIdea?.id;
      if (activeSession && (activeSession.status === "SUGGESTED" || activeSession.status === "STARTED")) {
        await transitionSession(activeSession, "SKIPPED");
        setActiveSession(null);
      }
      await pickAndSuggest(usedRestingOverride, skippedIdeaId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't skip this slip.");
    } finally {
      setLoadingPick(false);
    }
  }, [activeSession, currentIdea?.id, pickAndSuggest, usedRestingOverride, showToast]);

  const handleStart = useCallback(async () => {
    if (!currentIdea) return;
    setLoadingPick(true);
    try {
      const session =
        activeSession && activeSession.ideaId === currentIdea.id
          ? activeSession
          : await createSuggestedSession(currentIdea);
      const started = await transitionSession(session, "STARTED");
      setActiveSession(started);
      showToast(`Cozy mode on! Started "${currentIdea.title}" 🌸`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't start this break.");
    } finally {
      setLoadingPick(false);
    }
  }, [activeSession, currentIdea, showToast]);

  const handleComplete = useCallback(async () => {
    if (!currentIdea) return;
    setCelebrating(true);
    setBurstKey((k) => k + 1);
    try {
      const session =
        activeSession && activeSession.ideaId === currentIdea.id
          ? activeSession
          : await createSuggestedSession(currentIdea);
      await transitionSession(session, "COMPLETED");
      setActiveSession(null);

      // Compute updated streak immediately to detect newly unlocked rewards
      const nextEvents = [
        {
          id: session.id,
          ideaId: currentIdea.id,
          title: currentIdea.title,
          category: currentIdea.category,
          emoji: currentIdea.emoji,
          completedAt: new Date().toISOString(),
        },
        ...completedEvents,
      ];
      const nextStreak = computeEveningStreak(nextEvents).current;
      const prevBest = effectiveBestStreak;
      if (nextStreak > prevBest) {
        await updateBestStreak(nextStreak);
        const newlyUnlocked = ideas.filter(
          (i) => i.minStreakDays > prevBest && i.minStreakDays <= nextStreak
        );
        if (newlyUnlocked.length > 0) {
          showToast(
            `🎉 Streak reward unlocked: ${newlyUnlocked.map((r) => `${r.emoji} ${r.title}`).join(", ")}!`
          );
          return;
        }
      }

      showToast(
        currentIdea.cooldownDays > 0
          ? `Yay Disha! "${currentIdea.title}" stamped & resting ${currentIdea.cooldownDays}d 💗`
          : `Yay Disha! Stamped "${currentIdea.title}" on your calendar! 💗`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't complete that reset.");
    } finally {
      window.setTimeout(() => setCelebrating(false), 900);
    }
  }, [activeSession, currentIdea, completedEvents, effectiveBestStreak, ideas, showToast]);

  const handleOpenAdd = useCallback(() => {
    setEditingIdea(null);
    setModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((idea: Idea) => {
    setEditingIdea(idea);
    setModalOpen(true);
  }, []);

  const handleSaveIdea = useCallback(
    async (payload: CreateIdeaPayload, target: Idea | null) => {
      if (target) {
        const updated = await updateIdea(target, payload);
        setCurrentIdea(updated);
        setRevealKey((k) => k + 1);
        showToast(`Updated "${updated.title}" ✨`);
        return;
      }

      const created = await createIdea(payload);
      setCurrentIdea(created);
      setActiveSession(null);
      setRevealKey((k) => k + 1);
      setCycled(false);
      setUsedRestingOverride(false);
      if (selectedCategory !== "all" && selectedCategory !== created.category) {
        setSelectedCategory(created.category);
      }
      if (
        selectedDuration !== "all" &&
        created.duration !== "any" &&
        created.duration !== selectedDuration
      ) {
        setSelectedDuration("all");
      }
      showToast(`Tucked "${created.title}" into your jar!`);
    },
    [selectedCategory, selectedDuration, showToast]
  );

  const handleDeleteIdea = useCallback(
    async (id: string) => {
      try {
        await deleteIdea(id);
        setSeenByPool((prev) => {
          const updated: Record<string, string[]> = {};
          for (const [key, list] of Object.entries(prev)) {
            updated[key] = list.filter((item) => item !== id);
          }
          return updated;
        });
        if (currentIdea?.id === id) {
          setCurrentIdea(null);
          setActiveSession(null);
        }
        showToast("Tucked that slip out of the jar.");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Couldn't delete that idea.");
      }
    },
    [currentIdea?.id, showToast]
  );

  const handleDeleteHistory = useCallback(
    async (historyId: string) => {
      try {
        await deleteHistoryEntry(historyId);
        showToast("Removed that legacy log.");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Couldn't remove that log.");
      }
    },
    [showToast]
  );

  const handlePickSpecific = useCallback(
    async (idea: Idea) => {
      if (!isIdeaUnlocked(idea, effectiveBestStreak)) {
        showToast(`Reach a ${idea.minStreakDays}-day streak to unlock "${idea.title}"!`);
        return;
      }
      setSelectedCategory(idea.category);
      setSelectedDuration("all");
      setCurrentIdea(idea);
      setRevealKey((k) => k + 1);
      setCycled(false);
      setUsedRestingOverride(false);
      const key = `${idea.category}__all`;
      setSeenByPool((prev) => ({
        ...prev,
        [key]: Array.from(new Set([...(prev[key] ?? []), idea.id])),
      }));
      try {
        const session = await createSuggestedSession(idea);
        setActiveSession(session);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Couldn't prepare that slip.");
      }
    },
    [effectiveBestStreak, showToast]
  );

  const handleRestoreDefaults = useCallback(async () => {
    try {
      const { restored } = await restoreMissingStarterIdeas(ideas);
      if (restored === 0) {
        showToast("All starter slips & streak rewards are already in your jar!");
      } else {
        showToast(
          `Restored ${restored} missing ${restored === 1 ? "slip" : "slips"}! 🌸`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't restore starter ideas.");
    }
  }, [ideas, showToast]);

  const handleSaveRecap = useCallback(async () => {
    setSavingRecap(true);
    try {
      await saveWeeklyRecap(liveWeeklyRecap);
      showToast(`Saved ${liveWeeklyRecap.weekKey} recap postcard! 💌`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't save weekly recap.");
    } finally {
      setSavingRecap(false);
    }
  }, [liveWeeklyRecap, showToast]);

  const currentSeenCount = (seenByPool[poolKey] ?? []).length;

  return (
    <div className="app-shell">
      <div className="ambient-doodles" aria-hidden="true">
        <span className="doodle doodle-1">🎀</span>
        <span className="doodle doodle-2">🌷</span>
        <span className="doodle doodle-3">🍓</span>
        <span className="doodle doodle-4">🌸</span>
        <span className="doodle doodle-5">♡</span>
        <span className="doodle doodle-6">✨</span>
        <span className="doodle doodle-7">🫧</span>
        <span className="doodle doodle-8">☆</span>
      </div>

      <main className="content-layer">
        <Header
          totalIdeas={counts.all}
          syncStatus={syncStatus}
          syncMessage={syncMessage}
          onOpenAdd={handleOpenAdd}
          onOpenDrawer={() => setDrawerOpen(true)}
        />

        <CategoryPills
          selected={selectedCategory}
          selectedDuration={selectedDuration}
          counts={counts}
          onSelect={handleSelectCategory}
          onSelectDuration={handleSelectDuration}
        />

        <IdeaStage
          currentIdea={currentIdea}
          activeSession={activeSession}
          revealKey={revealKey}
          selectedCategory={selectedCategory}
          selectedDuration={selectedDuration}
          cycled={cycled}
          usedRestingOverride={usedRestingOverride}
          loading={loadingPick}
          celebrating={celebrating}
          seenCount={currentSeenCount}
          poolSize={poolSummary.poolSize}
          restingCount={poolSummary.restingCount}
          lockedCount={poolSummary.lockedCount}
          nextWakeAt={poolSummary.nextWakeAt}
          onPick={handlePick}
          onStart={handleStart}
          onComplete={handleComplete}
          onSkipAndPick={handleSkipAndPick}
          onEditCurrent={handleOpenEdit}
          onOpenAdd={handleOpenAdd}
          onResetDuration={() => handleSelectDuration("all")}
        />

        <RewardChest
          ideas={ideas}
          bestStreak={effectiveBestStreak}
          currentStreak={streakInfo.current}
          completedEvents={completedEvents}
          onPickReward={handlePickSpecific}
        />

        <div className="ribbon-divider" aria-hidden="true">
          <span>🎀 Cozy Memory Pages 🎀</span>
        </div>

        <WeeklyRecapCard
          latestRecap={latestRecap}
          livePreview={liveWeeklyRecap}
          saving={savingRecap}
          onSavePreview={handleSaveRecap}
        />

        <RecentLog entries={completedEvents} onDeleteEntry={handleDeleteHistory} />

        <footer className="site-footer">
          Made with maximum pink scrapbook vibes for Disha · synced live with Cloud Firestore
        </footer>
      </main>

      <AddIdeaModal
        open={modalOpen}
        defaultCategory={selectedCategory}
        editingIdea={editingIdea}
        onClose={() => {
          setModalOpen(false);
          setEditingIdea(null);
        }}
        onSave={handleSaveIdea}
      />

      <IdeasDrawer
        open={drawerOpen}
        ideas={ideas}
        bestStreak={effectiveBestStreak}
        completedEvents={completedEvents}
        onClose={() => setDrawerOpen(false)}
        onDelete={handleDeleteIdea}
        onEdit={handleOpenEdit}
        onPickSpecific={handlePickSpecific}
        onRestoreDefaults={handleRestoreDefaults}
      />

      <SparkleBurst burstKey={burstKey} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
