import { Check, Pencil, Play, RefreshCw, SkipForward, Sparkles } from "lucide-react";
import { CATEGORY_MAP, DURATION_MAP } from "../data/catalog";
import type {
  CategoryFilter,
  DurationFilter,
  Idea,
  ResetSession,
} from "../types/reset";

interface IdeaStageProps {
  currentIdea: Idea | null;
  activeSession: ResetSession | null;
  revealKey: number;
  selectedCategory: CategoryFilter;
  selectedDuration: DurationFilter;
  cycled: boolean;
  usedRestingOverride: boolean;
  loading: boolean;
  celebrating: boolean;
  seenCount: number;
  poolSize: number;
  restingCount: number;
  lockedCount: number;
  nextWakeAt: string | null;
  onPick: (allowResting?: boolean) => void;
  onStart: () => void;
  onComplete: () => void;
  onSkipAndPick: () => void;
  onEditCurrent: (idea: Idea) => void;
  onOpenAdd: () => void;
  onResetDuration: () => void;
}

const MICRO_NOTES: Record<Idea["category"], string> = {
  low_energy: "No rushing, no productivity goals — just cozy evening softness.",
  creative: "Let your hands play and make something cute just for you.",
  physical: "A gentle mood boost to shake the day off your shoulders.",
  uncategorized: "Some of the best resets refuse to sit in a box.",
};

function formatWakeTime(iso: string | null): string {
  if (!iso) return "soon";
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return "very soon";
  const hours = Math.ceil(diffMs / (60 * 60 * 1000));
  if (hours < 24) return `in ~${hours}h`;
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return `in ~${days}d`;
}

export function IdeaStage({
  currentIdea,
  activeSession,
  revealKey,
  selectedCategory,
  selectedDuration,
  cycled,
  usedRestingOverride,
  loading,
  celebrating,
  seenCount,
  poolSize,
  restingCount,
  lockedCount,
  nextWakeAt,
  onPick,
  onStart,
  onComplete,
  onSkipAndPick,
  onEditCurrent,
  onOpenAdd,
  onResetDuration,
}: IdeaStageProps) {
  const activeFilterMeta = selectedCategory === "all" ? null : CATEGORY_MAP[selectedCategory];
  const durationLabel =
    selectedDuration === "quick"
      ? "Quick · 15m"
      : selectedDuration === "cozy"
        ? "Cozy · 30m+"
        : null;

  const renderPolaroidDecor = () => (
    <>
      <div className="washi-tape washi-pink washi-left" aria-hidden="true" />
      <div className="washi-tape washi-mint washi-right" aria-hidden="true" />
      <span className="corner-sticker sticker-bow" aria-hidden="true">🎀</span>
      <span className="corner-sticker sticker-flower" aria-hidden="true">🌸</span>
      <span className="corner-sticker sticker-sparkle" aria-hidden="true">✨</span>
    </>
  );

  if (!currentIdea) {
    const emptyPool = poolSize === 0;
    const allResting = emptyPool && restingCount > 0;
    const isDurationFiltered = selectedDuration !== "all";
    return (
      <div className="polaroid-wrap">
        {renderPolaroidDecor()}
        <section className="stage-card" aria-live="polite">
          <div className="stage-inner">
            <div className="stage-emoji-bubble" aria-hidden="true">
              {allResting ? "😴" : activeFilterMeta ? activeFilterMeta.emoji : "🌸"}
            </div>
            <h2 className="stage-title">
              {allResting
                ? "All slips are taking a cozy nap!"
                : emptyPool
                  ? "No matches in this slip!"
                  : "Ready for your evening reset?"}
            </h2>
            <p className="stage-note">
              {allResting
                ? `You already did these recently! Next slip wakes up ${formatWakeTime(nextWakeAt)}.`
                : emptyPool
                  ? isDurationFiltered
                    ? `Nothing ready under ${activeFilterMeta?.label ?? "all ideas"} for ${durationLabel}. Want to peek at any duration instead?`
                    : lockedCount > 0
                      ? `Your ${lockedCount} matching ${lockedCount === 1 ? "slip is" : "slips are"} locked in the streak treasure chest!`
                      : `Add your first idea to ${activeFilterMeta?.label ?? "your jar"} and it'll pop right up here.`
                  : activeFilterMeta
                    ? `Drawing from ${activeFilterMeta.label}${durationLabel ? ` · ${durationLabel}` : ""} (${poolSize} ready${restingCount > 0 ? `, ${restingCount} resting` : ""}).`
                    : `One tap to pull a whimsical${durationLabel ? ` ${durationLabel.toLowerCase()}` : ""} break from ${poolSize} ready evening ideas${restingCount > 0 ? ` (${restingCount} resting)` : ""}.`}
            </p>
            <div className="stage-actions">
              {allResting ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => onPick(true)}
                    disabled={loading}
                  >
                    <Sparkles size={19} />
                    <span>Pick from resting slips</span>
                  </button>
                  {isDurationFiltered && (
                    <button type="button" className="btn btn-soft" onClick={onResetDuration}>
                      <span>Show any time</span>
                    </button>
                  )}
                </>
              ) : emptyPool && isDurationFiltered ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={onResetDuration}
                  >
                    <Sparkles size={19} />
                    <span>Show any time</span>
                  </button>
                  <button type="button" className="btn btn-soft" onClick={onOpenAdd}>
                    <span>Add an idea</span>
                  </button>
                </>
              ) : emptyPool ? (
                <button type="button" className="btn btn-primary btn-lg" onClick={onOpenAdd}>
                  <Sparkles size={19} />
                  <span>Add an idea</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => onPick(false)}
                  disabled={loading}
                >
                  <Sparkles size={19} />
                  <span>{loading ? "Shuffling stickers..." : "Pick my evening reset"}</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const categoryMeta = CATEGORY_MAP[currentIdea.category];
  const durationMeta = DURATION_MAP[currentIdea.duration] ?? DURATION_MAP.any;
  const sessionStatus = activeSession?.ideaId === currentIdea.id ? activeSession.status : null;

  return (
    <div className="polaroid-wrap">
      {renderPolaroidDecor()}
      <section className="stage-card" aria-live="polite">
        <div key={revealKey} className="stage-inner pop">
          <div className="stage-emoji-bubble" aria-hidden="true">
            {currentIdea.emoji}
          </div>

          <div className="badge-row">
            {sessionStatus && (
              <span className={`stage-badge status-badge status-${sessionStatus.toLowerCase()}`}>
                <span>
                  {sessionStatus === "STARTED"
                    ? "🌸 In progress"
                    : "💌 Suggested"}
                </span>
              </span>
            )}

            <span
              className="stage-badge"
              style={{
                backgroundColor: categoryMeta.softBg,
                borderColor: categoryMeta.border,
                color: categoryMeta.accent,
              }}
            >
              <span aria-hidden="true">{categoryMeta.emoji}</span>
              <span>{categoryMeta.label}</span>
            </span>

            <span className="stage-badge duration-badge">
              <span aria-hidden="true">{durationMeta.emoji}</span>
              <span>{durationMeta.label}</span>
            </span>
          </div>

          <h2 className="stage-title">{currentIdea.title}</h2>

          {currentIdea.note ? (
            <p className="sticky-note">💌 {currentIdea.note}</p>
          ) : (
            <p className="stage-note">{MICRO_NOTES[currentIdea.category]}</p>
          )}

          {usedRestingOverride && (
            <span className="cycled-pill">
              <span>😴 Woke up a resting slip early!</span>
            </span>
          )}

          {cycled && !usedRestingOverride && (
            <span className="cycled-pill">
              <span aria-hidden="true">🌷</span>
              <span>You saw them all — starting a fresh round!</span>
            </span>
          )}

          <div className="stage-actions">
            {sessionStatus !== "STARTED" && (
              <button
                type="button"
                className="btn btn-soft"
                onClick={onStart}
                disabled={loading || celebrating}
              >
                <Play size={16} />
                <span>Start this break</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-mint"
              onClick={onComplete}
              disabled={loading || celebrating}
            >
              <Check size={18} strokeWidth={2.7} />
              <span>{celebrating ? "Yay!" : "I did it!"}</span>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={onSkipAndPick}
              disabled={loading || celebrating}
            >
              {sessionStatus === "STARTED" ? (
                <SkipForward size={17} />
              ) : (
                <RefreshCw size={17} />
              )}
              <span>
                {loading
                  ? "Shuffling..."
                  : sessionStatus === "STARTED"
                    ? "Skip for now"
                    : "Give me something new"}
              </span>
            </button>

            <button
              type="button"
              className="btn btn-soft"
              onClick={() => onEditCurrent(currentIdea)}
              title="Edit this idea, cooldown, or note"
            >
              <Pencil size={15} />
              <span>Edit</span>
            </button>
          </div>

          <p className="stage-hint">
            {poolSize > 1
              ? `Slip ${Math.min(seenCount, poolSize)} of ${poolSize} ready`
              : "1 ready slip"}
            {currentIdea.cooldownDays > 0
              ? ` · rests ${currentIdea.cooldownDays}d after completing`
              : " · no cooldown"}
            {restingCount > 0 ? ` · ${restingCount} resting` : ""}
          </p>
        </div>
      </section>
    </div>
  );
}
