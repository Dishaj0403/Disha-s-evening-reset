import { CSSProperties, FormEvent, useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  CATEGORIES,
  CATEGORY_MAP,
  COOLDOWN_PRESETS,
  DEFAULT_COOLDOWN_DAYS,
  DURATION_OPTIONS,
  STREAK_PRESETS,
} from "../data/catalog";
import type {
  CategoryFilter,
  CategoryId,
  CreateIdeaPayload,
  DurationTag,
  Idea,
} from "../types/reset";

interface AddIdeaModalProps {
  open: boolean;
  defaultCategory: CategoryFilter;
  editingIdea: Idea | null;
  onClose: () => void;
  onSave: (payload: CreateIdeaPayload, editingIdea: Idea | null) => Promise<void>;
}

const EMOJI_CHOICES = [
  "🌸", "✨", "🕯️", "🍵", "🎨", "🧶", "📖", "🎧",
  "🛁", "💅", "🎀", "🍓", "🧁", "🥐", "💃", "📞",
];

export function AddIdeaModal({
  open,
  defaultCategory,
  editingIdea,
  onClose,
  onSave,
}: AddIdeaModalProps) {
  const isEditing = Boolean(editingIdea);
  const initialCat: CategoryId =
    editingIdea?.category ?? (defaultCategory === "all" ? "low_energy" : defaultCategory);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CategoryId>(initialCat);
  const [duration, setDuration] = useState<DurationTag>("any");
  const [cooldownDays, setCooldownDays] = useState<number>(DEFAULT_COOLDOWN_DAYS);
  const [minStreakDays, setMinStreakDays] = useState<number>(0);
  const [note, setNote] = useState("");
  const [emoji, setEmoji] = useState(CATEGORY_MAP[initialCat].emoji);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingIdea) {
      setTitle(editingIdea.title);
      setCategory(editingIdea.category);
      setDuration(editingIdea.duration);
      setCooldownDays(editingIdea.cooldownDays);
      setMinStreakDays(editingIdea.minStreakDays);
      setNote(editingIdea.note);
      setEmoji(editingIdea.emoji);
    } else {
      const nextCat: CategoryId = defaultCategory === "all" ? "low_energy" : defaultCategory;
      setTitle("");
      setCategory(nextCat);
      setDuration("any");
      setCooldownDays(DEFAULT_COOLDOWN_DAYS);
      setMinStreakDays(0);
      setNote("");
      setEmoji(CATEGORY_MAP[nextCat].emoji);
    }
    setError(null);
  }, [open, editingIdea, defaultCategory]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = title.replace(/\s+/g, " ").trim();
    if (!cleaned) {
      setError("Give your evening break idea a cute little name first.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave(
        {
          title: cleaned,
          category,
          duration,
          cooldownDays,
          minStreakDays,
          note: note.replace(/\s+/g, " ").trim(),
          emoji,
        },
        editingIdea
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that idea just yet.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-idea-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-head">
          <div>
            <h2 id="add-idea-heading" className="modal-title">
              {isEditing ? "Edit your idea slip" : "Tuck in a new idea"}
            </h2>
            <p className="modal-sub">
              {isEditing
                ? "Tweak the vibe, cooldown, streak lock, or little note."
                : "Write a cute slip to fold into your evening jar."}
            </p>
          </div>
          <button
            type="button"
            className="icon-close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <label className="field">
          <span className="field-label">What&apos;s the break idea?</span>
          <input
            type="text"
            className="text-input"
            placeholder="e.g. Make strawberry milk & doodle"
            value={title}
            maxLength={80}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="field">
          <span className="field-label">Where does it belong?</span>
          <div className="category-grid">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`cat-choice left ${category === cat.id ? "selected" : ""}`}
                style={
                  {
                    "--choice-bg": cat.softBg,
                    "--choice-fg": cat.accent,
                  } as CSSProperties
                }
                onClick={() => {
                  setCategory(cat.id);
                  if (!isEditing) setEmoji(cat.emoji);
                }}
              >
                <span aria-hidden="true">{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Time vibe</span>
          <div className="duration-grid">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`cat-choice ${duration === opt.id ? "selected" : ""}`}
                style={
                  {
                    "--choice-bg": "#FFF7D8",
                    "--choice-fg": "#825F11",
                  } as CSSProperties
                }
                onClick={() => setDuration(opt.id)}
              >
                <span aria-hidden="true">{opt.emoji}</span>
                <span>{opt.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="two-col-fields">
          <div className="field">
            <span className="field-label">Cooldown after done</span>
            <div className="mini-chip-row">
              {COOLDOWN_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`cat-choice mini ${cooldownDays === preset.value ? "selected" : ""}`}
                  style={
                    {
                      "--choice-bg": "#E8F7F0",
                      "--choice-fg": "#276248",
                    } as CSSProperties
                  }
                  onClick={() => setCooldownDays(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Streak unlock</span>
            <div className="mini-chip-row">
              {STREAK_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`cat-choice mini ${minStreakDays === preset.value ? "selected" : ""}`}
                  style={
                    {
                      "--choice-bg": "#F3E8FF",
                      "--choice-fg": "#7C4DA3",
                    } as CSSProperties
                  }
                  onClick={() => setMinStreakDays(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="field">
          <span className="field-label">
            <span>Tiny sticky note (optional)</span>
            <span className="field-hint">{note.length}/160</span>
          </span>
          <textarea
            className="text-area"
            placeholder="e.g. Grab the pink glitter pens & cozy socks!"
            value={note}
            maxLength={160}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <div className="field">
          <span className="field-label">Pick a tiny charm</span>
          <div className="emoji-picker">
            {EMOJI_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                className={`emoji-btn ${emoji === choice ? "selected" : ""}`}
                onClick={() => setEmoji(choice)}
                aria-label={`Use emoji ${choice}`}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-soft" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Saving..." : isEditing ? "Save changes" : "Save to jar"}
          </button>
        </div>
      </form>
    </div>
  );
}
