import { CSSProperties } from "react";
import { CATEGORIES } from "../data/catalog";
import type { CategoryCounts, CategoryFilter, DurationFilter } from "../types/reset";

interface CategoryPillsProps {
  selected: CategoryFilter;
  selectedDuration: DurationFilter;
  counts: CategoryCounts;
  onSelect: (category: CategoryFilter) => void;
  onSelectDuration: (duration: DurationFilter) => void;
}

const TIME_CHIPS: Array<{ id: DurationFilter; label: string; emoji: string }> = [
  { id: "all", label: "Any time", emoji: "🎀" },
  { id: "quick", label: "Quick · 15m", emoji: "⚡" },
  { id: "cozy", label: "Cozy · 30m+", emoji: "🫖" },
];

export function CategoryPills({
  selected,
  selectedDuration,
  counts,
  onSelect,
  onSelectDuration,
}: CategoryPillsProps) {
  return (
    <div className="filter-stack">
      <nav className="category-strip" aria-label="Filter evening break categories">
        <button
          type="button"
          className={`cat-pill ${selected === "all" ? "active" : ""}`}
          style={
            {
              "--pill-bg": "#FDE2EC",
              "--pill-border": "#E57FA3",
              "--pill-fg": "#AD3A63",
            } as CSSProperties
          }
          onClick={() => onSelect("all")}
          aria-pressed={selected === "all"}
        >
          <span aria-hidden="true">🎀</span>
          <span>Surprise me</span>
          <span className="cat-pill-count">{counts.all}</span>
        </button>

        {CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            className={`cat-pill ${selected === category.id ? "active" : ""}`}
            style={
              {
                "--pill-bg": category.softBg,
                "--pill-border": category.accent,
                "--pill-fg": category.accent,
              } as CSSProperties
            }
            onClick={() => onSelect(category.id)}
            aria-pressed={selected === category.id}
          >
            <span aria-hidden="true">{category.emoji}</span>
            <span>{category.label}</span>
            <span className="cat-pill-count">{counts[category.id]}</span>
          </button>
        ))}
      </nav>

      <div className="time-strip" role="group" aria-label="Filter by available time">
        <span className="time-label">Time vibe:</span>
        {TIME_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={`time-chip ${selectedDuration === chip.id ? "active" : ""}`}
            onClick={() => onSelectDuration(chip.id)}
            aria-pressed={selectedDuration === chip.id}
          >
            <span aria-hidden="true">{chip.emoji}</span>
            <span>{chip.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
