import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { CATEGORY_MAP } from "../data/catalog";
import { buildMonthCalendar, computeEveningStreak } from "../services/logic";
import type { HistoryEntry } from "../types/reset";

interface RecentLogProps {
  entries: HistoryEntry[];
  onDeleteEntry: (id: string) => Promise<void>;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

function formatDayHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function RecentLog({ entries, onDeleteEntry }: RecentLogProps) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const streak = useMemo(() => computeEveningStreak(entries), [entries]);
  const cells = useMemo(
    () => buildMonthCalendar(entries, viewYear, viewMonth),
    [entries, viewYear, viewMonth]
  );

  const selectedCell = selectedDayKey
    ? cells.find((c) => c.dateKey === selectedDayKey) ?? null
    : null;

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDayKey(null);
  }

  const recentEntries = entries.slice(0, 6);

  return (
    <div className="scrap-spread">
      {/* Heart Calendar & Soft Streak Card */}
      <section className="scrap-card tilt-left" aria-label="Evening reset calendar">
        <div className="washi-tape washi-butter washi-center" aria-hidden="true" />

        <div className="section-head">
          <h2 className="section-title">
            <span aria-hidden="true">📅</span>
            <span>Cozy calendar</span>
          </h2>
          <span className="streak-badge">
            <span aria-hidden="true">{streak.current > 0 ? "💖" : "🌱"}</span>
            <span>
              {streak.current > 0
                ? `${streak.current} ${streak.current === 1 ? "evening" : "evenings"} glowing`
                : "Fresh cozy start"}
            </span>
          </span>
        </div>

        <div className="calendar-nav">
          <button
            type="button"
            className="mini-btn"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="calendar-month-label">{monthLabel}</span>
          <button
            type="button"
            className="mini-btn"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="cal-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <span key={day} className="cal-weekday">{day}</span>
          ))}
        </div>

        <div className="cal-grid">
          {cells.map((cell) => {
            const hasEntries = cell.entries.length > 0;
            const isSelected = selectedDayKey === cell.dateKey;
            return (
              <button
                key={cell.dateKey}
                type="button"
                className={[
                  "cal-cell",
                  !cell.inCurrentMonth ? "muted" : "",
                  cell.isToday ? "today" : "",
                  hasEntries ? "has-entry" : "",
                  isSelected ? "selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() =>
                  setSelectedDayKey((prev) => (prev === cell.dateKey ? null : cell.dateKey))
                }
                aria-label={`${formatDayHeading(cell.dateKey)}: ${cell.entries.length} completed`}
              >
                <span>{cell.dayNumber}</span>
                {hasEntries && <span className="cal-heart" aria-hidden="true">💗</span>}
              </button>
            );
          })}
        </div>

        {selectedCell && (
          <div className="day-peek">
            <p className="day-peek-title">
              🎀 {formatDayHeading(selectedCell.dateKey)}
            </p>
            {selectedCell.entries.length === 0 ? (
              <p className="recent-empty" style={{ margin: 0, fontSize: "0.83rem" }}>
                No resets logged this day — rest counts too!
              </p>
            ) : (
              <ul className="recent-list">
                {selectedCell.entries.map((entry) => (
                  <li key={entry.id} className="recent-item">
                    <span className="recent-emoji" aria-hidden="true">
                      {entry.emoji}
                    </span>
                    <div className="recent-meta">
                      <span className="recent-name">{entry.title}</span>
                      <span className="recent-time">
                        {CATEGORY_MAP[entry.category]?.shortLabel ?? "Break"}
                      </span>
                    </div>
                    {entry.source !== "session" && (
                      <button
                        type="button"
                        className={`mini-btn danger ${confirmDeleteId === entry.id ? "confirm-del" : ""}`}
                        onClick={async () => {
                          if (confirmDeleteId !== entry.id) {
                            setConfirmDeleteId(entry.id);
                            return;
                          }
                          setConfirmDeleteId(null);
                          await onDeleteEntry(entry.id);
                        }}
                        aria-label={`Remove ${entry.title} log`}
                      >
                        <Trash2 size={12} />
                        {confirmDeleteId === entry.id && <span>Sure?</span>}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Recent Resets Card */}
      <section className="scrap-card tilt-right" aria-label="Recent evening resets">
        <div className="washi-tape washi-pink washi-center" aria-hidden="true" />

        <div className="section-head">
          <h2 className="section-title">
            <span aria-hidden="true">🌷</span>
            <span>Recent resets</span>
          </h2>
          <span className="section-sub">
            {entries.length > 0 ? `${streak.totalDays} cozy ${streak.totalDays === 1 ? "day" : "days"}` : "No pressure"}
          </span>
        </div>

        {recentEntries.length === 0 ? (
          <p className="recent-empty">
            Tap <strong>&ldquo;I did it!&rdquo;</strong> after a break to stamp a cute little heart on your calendar.
          </p>
        ) : (
          <ul className="recent-list">
            {recentEntries.map((entry) => {
              const cat = CATEGORY_MAP[entry.category];
              const confirming = confirmDeleteId === entry.id;
              return (
                <li key={entry.id} className="recent-item">
                  <span
                    className="recent-emoji"
                    style={{ backgroundColor: cat?.softBg ?? "#fff0f5" }}
                    aria-hidden="true"
                  >
                    {entry.emoji}
                  </span>
                  <div className="recent-meta">
                    <span className="recent-name">{entry.title}</span>
                    <span className="recent-time">
                      {cat?.shortLabel ?? "Break"} · {formatRelativeTime(entry.completedAt)}
                    </span>
                  </div>
                  {entry.source !== "session" && (
                    <button
                      type="button"
                      className={`mini-btn danger ${confirming ? "confirm-del" : ""}`}
                      onClick={async () => {
                        if (!confirming) {
                          setConfirmDeleteId(entry.id);
                          return;
                        }
                        setConfirmDeleteId(null);
                        await onDeleteEntry(entry.id);
                      }}
                      title={confirming ? "Click again to undo" : "Remove accidental log"}
                      aria-label={confirming ? `Confirm undo ${entry.title}` : `Undo ${entry.title} log`}
                    >
                      <Trash2 size={12} />
                      {confirming && <span>Undo?</span>}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
