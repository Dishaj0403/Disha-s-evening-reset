import { BookHeart, Plus } from "lucide-react";

export type SyncStatus = "connecting" | "synced" | "offline";

interface HeaderProps {
  totalIdeas: number;
  syncStatus: SyncStatus;
  syncMessage?: string | null;
  onOpenAdd: () => void;
  onOpenDrawer: () => void;
}

const STATUS_LABEL: Record<SyncStatus, string> = {
  connecting: "Opening jar...",
  synced: "Live synced",
  offline: "Offline cozy mode",
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Morning daydream? Pick tonight's break early ☁️";
  if (hour < 17) return "Almost evening — pick your cozy reward soon 🍓";
  if (hour < 21) return "It's evening reset o'clock — you earned something sweet 🌷";
  return "Soft late-night unwind — zero pressure, pure comfort 🌙";
}

export function Header({
  totalIdeas,
  syncStatus,
  syncMessage,
  onOpenAdd,
  onOpenDrawer,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="brand-block">
        <div className="brand-eyebrow">
          <span>🎀 Scrapbook jar</span>
          <span
            className="mode-pill"
            title={
              syncMessage ||
              (syncStatus === "synced"
                ? "Synced in real time across your phone and laptop"
                : syncStatus === "connecting"
                  ? "Connecting to your shared Cloud Firestore jar"
                  : "Showing saved starter ideas while offline")
            }
          >
            <span className={`mode-dot ${syncStatus === "synced" ? "live" : ""}`} />
            {STATUS_LABEL[syncStatus]}
          </span>
        </div>
        <h1 className="brand-title">
          Disha&apos;s <em>Evening Reset</em>
        </h1>
        <p className="brand-subtitle">{getTimeGreeting()}</p>
      </div>

      <div className="header-actions">
        <button type="button" className="btn btn-soft" onClick={onOpenDrawer}>
          <BookHeart size={18} strokeWidth={2.2} />
          <span>My Ideas</span>
          <span className="count-chip">{totalIdeas}</span>
        </button>
        <button type="button" className="btn btn-primary" onClick={onOpenAdd}>
          <Plus size={18} strokeWidth={2.6} />
          <span>Add Idea</span>
        </button>
      </div>
    </header>
  );
}
