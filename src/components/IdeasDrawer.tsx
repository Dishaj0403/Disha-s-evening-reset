import { useEffect, useState } from "react";
import { Pencil, Play, RotateCcw, Trash2, X } from "lucide-react";
import { CATEGORIES, DURATION_MAP } from "../data/catalog";
import { getCooldownStatus, isIdeaUnlocked } from "../services/logic";
import type { HistoryEntry, Idea } from "../types/reset";

interface IdeasDrawerProps {
  open: boolean;
  ideas: Idea[];
  bestStreak: number;
  completedEvents: HistoryEntry[];
  onClose: () => void;
  onDelete: (id: string) => Promise<void>;
  onEdit: (idea: Idea) => void;
  onPickSpecific: (idea: Idea) => void;
  onRestoreDefaults: () => Promise<void>;
}

export function IdeasDrawer({
  open,
  ideas,
  bestStreak,
  completedEvents,
  onClose,
  onDelete,
  onEdit,
  onPickSpecific,
  onRestoreDefaults,
}: IdeasDrawerProps) {
  const [query, setQuery] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setConfirmId(null);
    }
  }, [open]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? ideas.filter(
        (idea) =>
          idea.title.toLowerCase().includes(trimmed) ||
          idea.note.toLowerCase().includes(trimmed)
      )
    : ideas;

  async function handleRestore() {
    setRestoring(true);
    try {
      await onRestoreDefaults();
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div
      className="overlay-backdrop drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div>
            <h2 id="drawer-heading" className="modal-title">
              My Evening Ideas 🎀
            </h2>
            <p className="modal-sub">
              {ideas.length} cozy {ideas.length === 1 ? "slip" : "slips"} folded in your shared jar
            </p>
          </div>
          <button
            type="button"
            className="icon-close"
            onClick={onClose}
            aria-label="Close ideas drawer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-search">
          <input
            type="search"
            className="text-input"
            placeholder="Search titles or sticky notes..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="drawer-body">
          {filtered.length === 0 ? (
            <div className="drawer-empty">
              No matching slips found — maybe tuck in a new idea? ✨
            </div>
          ) : (
            CATEGORIES.map((category) => {
              const groupIdeas = filtered.filter((idea) => idea.category === category.id);
              if (groupIdeas.length === 0) return null;

              return (
                <section key={category.id} className="drawer-group">
                  <div className="drawer-group-head" style={{ color: category.accent }}>
                    <span>
                      {category.emoji} {category.label}
                    </span>
                    <span>{groupIdeas.length}</span>
                  </div>
                  <div className="drawer-list">
                    {groupIdeas.map((idea) => {
                      const confirming = confirmId === idea.id;
                      const dur = DURATION_MAP[idea.duration] ?? DURATION_MAP.any;
                      const unlocked = isIdeaUnlocked(idea, bestStreak);
                      const cd = getCooldownStatus(idea, completedEvents);

                      return (
                        <div
                          key={idea.id}
                          className={`drawer-item ${!unlocked ? "is-locked" : ""}`}
                        >
                          <span className="drawer-item-emoji" aria-hidden="true">
                            {unlocked ? idea.emoji : "🔒"}
                          </span>
                          <div className="drawer-item-body">
                            <span className="drawer-item-title">{idea.title}</span>
                            <span className="drawer-item-meta">
                              {dur.emoji} {dur.shortLabel}
                              {!unlocked ? ` · 🔒 ${idea.minStreakDays}d streak` : ""}
                              {unlocked && cd.onCooldown ? ` · 😴 Resting (${cd.label})` : ""}
                              {idea.note ? ` · ${idea.note}` : ""}
                            </span>
                          </div>
                          <div className="drawer-item-actions">
                            <button
                              type="button"
                              className="mini-btn"
                              disabled={!unlocked}
                              onClick={() => {
                                onPickSpecific(idea);
                                onClose();
                              }}
                              title={
                                unlocked
                                  ? cd.onCooldown
                                    ? "Pick early even though resting"
                                    : "Pick this for tonight"
                                  : `Unlock at ${idea.minStreakDays}-day streak`
                              }
                              aria-label={`Pick ${idea.title}`}
                            >
                              <Play size={13} />
                            </button>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => {
                                onEdit(idea);
                                onClose();
                              }}
                              title="Edit idea"
                              aria-label={`Edit ${idea.title}`}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className={`mini-btn danger ${confirming ? "confirm-del" : ""}`}
                              onClick={async () => {
                                if (!confirming) {
                                  setConfirmId(idea.id);
                                  return;
                                }
                                setConfirmId(null);
                                await onDelete(idea.id);
                              }}
                              title={confirming ? "Click again to remove" : "Delete idea"}
                              aria-label={
                                confirming
                                  ? `Confirm delete ${idea.title}`
                                  : `Delete ${idea.title}`
                              }
                            >
                              <Trash2 size={13} />
                              {confirming && <span>Sure?</span>}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}

          <div style={{ display: "flex", justifyContent: "center", paddingTop: "6px" }}>
            <button
              type="button"
              className="mini-btn"
              onClick={handleRestore}
              disabled={restoring}
            >
              <RotateCcw size={13} />
              <span>{restoring ? "Restoring..." : "Restore missing starter ideas & rewards"}</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
