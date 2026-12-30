import { Lock, Sparkles } from "lucide-react";
import { getCooldownStatus, isIdeaUnlocked } from "../services/logic";
import type { HistoryEntry, Idea } from "../types/reset";

interface RewardChestProps {
  ideas: Idea[];
  bestStreak: number;
  currentStreak: number;
  completedEvents: HistoryEntry[];
  onPickReward: (idea: Idea) => void;
}

export function RewardChest({
  ideas,
  bestStreak,
  currentStreak,
  completedEvents,
  onPickReward,
}: RewardChestProps) {
  const lockedSlips = ideas
    .filter((idea) => idea.minStreakDays > 0)
    .sort((a, b) => a.minStreakDays - b.minStreakDays);

  if (lockedSlips.length === 0) return null;

  const unlockedCount = lockedSlips.filter((idea) => isIdeaUnlocked(idea, bestStreak)).length;

  return (
    <section className="reward-chest" aria-label="Streak reward unlocks">
      <div className="section-head">
        <h2 className="section-title">
          <span aria-hidden="true">🎁</span>
          <span>Streak treasure chest</span>
        </h2>
        <span className="streak-badge">
          <Sparkles size={13} aria-hidden="true" />
          <span>
            {unlockedCount}/{lockedSlips.length} unlocked · best {bestStreak}d
          </span>
        </span>
      </div>

      <div className="reward-grid">
        {lockedSlips.map((idea) => {
          const unlocked = isIdeaUnlocked(idea, bestStreak);
          const progress = Math.min(100, Math.round((bestStreak / idea.minStreakDays) * 100));
          const cd = getCooldownStatus(idea, completedEvents);

          return (
            <button
              key={idea.id}
              type="button"
              className={`reward-tile ${unlocked ? "unlocked" : "locked"}`}
              onClick={() => {
                if (unlocked) onPickReward(idea);
              }}
              disabled={!unlocked}
              title={
                unlocked
                  ? `Unlocked! Click to pick ${idea.title}`
                  : `Reach a ${idea.minStreakDays}-day streak to unlock (best: ${bestStreak}d, current: ${currentStreak}d)`
              }
            >
              <div className="reward-top">
                <span className="reward-emoji" aria-hidden="true">
                  {unlocked ? idea.emoji : "🔒"}
                </span>
                <span className={`reward-pill ${unlocked ? "is-open" : ""}`}>
                  {unlocked ? (cd.onCooldown ? `😴 ${cd.label}` : "Unlocked!") : `${idea.minStreakDays}d streak`}
                </span>
              </div>
              <span className="reward-title">{idea.title}</span>
              {!unlocked && (
                <>
                  <div className="reward-bar">
                    <div className="reward-bar-fill" style={{ width: `${progress}%` }} />
                  </div>
                  <span className="reward-progress-text">
                    <Lock size={11} aria-hidden="true" />
                    <span>
                      {bestStreak} / {idea.minStreakDays} evenings glowing
                    </span>
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
