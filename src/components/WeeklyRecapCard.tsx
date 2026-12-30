import { CalendarHeart, RefreshCw } from "lucide-react";
import { CATEGORY_MAP } from "../data/catalog";
import type { WeeklyRecap } from "../types/reset";

interface WeeklyRecapCardProps {
  latestRecap: WeeklyRecap | null;
  livePreview: WeeklyRecap;
  saving: boolean;
  onSavePreview: () => Promise<void>;
}

function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function WeeklyRecapCard({
  latestRecap,
  livePreview,
  saving,
  onSavePreview,
}: WeeklyRecapCardProps) {
  const display = latestRecap ?? livePreview;
  const isSaved = Boolean(latestRecap);
  const topCatMeta =
    display.topCategory !== "none" ? CATEGORY_MAP[display.topCategory] : null;

  return (
    <section className="scrap-card recap-card" aria-label="Sunday weekly recap">
      <div className="washi-tape washi-mint washi-left" aria-hidden="true" />
      <div className="washi-tape washi-pink washi-right" aria-hidden="true" />

      <div className="section-head">
        <div>
          <h2 className="section-title">
            <CalendarHeart size={20} aria-hidden="true" />
            <span>Sunday Weekly Recap</span>
          </h2>
          <p className="recap-sub">
            {display.weekKey} · {formatShortDate(display.weekStart)} –{" "}
            {formatShortDate(display.weekEnd)}
          </p>
        </div>

        <div className="recap-head-actions">
          <span className="schedule-pill" title="GitHub Actions posts your recap every Sunday at 8:00 PM IST">
            {isSaved && display.source === "github-actions"
              ? "📬 Auto-posted Sunday"
              : "📬 Sundays 8pm IST"}
          </span>
          <button
            type="button"
            className="mini-btn"
            onClick={onSavePreview}
            disabled={saving}
            title="Refresh & save this week's recap postcard"
          >
            <RefreshCw size={12} />
            <span>{saving ? "Saving..." : isSaved ? "Refresh" : "Save recap"}</span>
          </button>
        </div>
      </div>

      <div className="recap-stats">
        <div className="recap-stat">
          <span className="recap-num">{display.totalCompleted}</span>
          <span className="recap-label">Completed</span>
        </div>
        <div className="recap-stat">
          <span className="recap-num">{display.totalStarted}</span>
          <span className="recap-label">In progress</span>
        </div>
        <div className="recap-stat">
          <span className="recap-num">{display.totalSkipped}</span>
          <span className="recap-label">Skipped</span>
        </div>
        <div className="recap-stat">
          <span className="recap-num">{display.streakAtRecap}d</span>
          <span className="recap-label">Streak</span>
        </div>
      </div>

      {display.totalCompleted === 0 ? (
        <p className="recent-empty" style={{ margin: 0 }}>
          This week&apos;s postcard is still fresh — finish an evening reset to fill it with little pink stamps!
        </p>
      ) : (
        <div className="recap-highlights">
          {topCatMeta && (
            <span
              className="stage-badge"
              style={{
                backgroundColor: topCatMeta.softBg,
                borderColor: topCatMeta.border,
                color: topCatMeta.accent,
              }}
            >
              <span>{topCatMeta.emoji}</span>
              <span>Favorite vibe: {topCatMeta.shortLabel}</span>
            </span>
          )}
          {display.topIdeaTitle && (
            <span className="stage-badge duration-badge">
              <span>{display.topIdeaEmoji || "✨"}</span>
              <span>Most loved: {display.topIdeaTitle}</span>
            </span>
          )}
        </div>
      )}
    </section>
  );
}
