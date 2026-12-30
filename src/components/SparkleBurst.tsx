import { CSSProperties, useMemo } from "react";

interface SparkleBurstProps {
  burstKey: number;
}

const SYMBOLS = ["✨", "🌸", "💖", "🌷", "⭐", "🎀", "🫧", "💕"];
const COLORS = ["#F27AA4", "#C993F5", "#FFAD99", "#7AD3B0", "#F7C95C"];

export function SparkleBurst({ burstKey }: SparkleBurstProps) {
  const pieces = useMemo(() => {
    if (burstKey === 0) return [];
    return Array.from({ length: 24 }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / 24 + (Math.random() - 0.5) * 0.28;
      const distance = 110 + Math.random() * 190;
      return {
        id: `${burstKey}_${idx}`,
        symbol: SYMBOLS[idx % SYMBOLS.length],
        color: COLORS[idx % COLORS.length],
        dx: `${Math.round(Math.cos(angle) * distance)}px`,
        dy: `${Math.round(Math.sin(angle) * distance - 36)}px`,
        rot: `${Math.round((Math.random() - 0.5) * 180)}deg`,
        sz: `${16 + Math.round(Math.random() * 14)}px`,
        dur: `${900 + Math.round(Math.random() * 450)}ms`,
      };
    });
  }, [burstKey]);

  if (burstKey === 0) return null;

  return (
    <div key={burstKey} className="sparkle-layer" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="sparkle-piece"
          style={
            {
              "--dx": p.dx,
              "--dy": p.dy,
              "--rot": p.rot,
              "--sz": p.sz,
              "--clr": p.color,
              "--dur": p.dur,
            } as CSSProperties
          }
        >
          {p.symbol}
        </span>
      ))}
    </div>
  );
}
