import type { PricePoint } from "@/lib/marketData";

const W = 320;
const H = 90;
const PAD = 6;

const money = (n: number) => `$${n.toFixed(2)}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// Stock-ticker style: one line, green or red by the change across the window.
export default function PriceChart({ history, label }: { history: PricePoint[]; label: string }) {
  if (history.length < 2) {
    return <p className="text-xs text-muted">Not enough price history yet for a chart.</p>;
  }

  const prices = history.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const first = history[0];
  const last = history[history.length - 1];
  const change = last.price - first.price;
  const pct = first.price ? (change / first.price) * 100 : 0;
  const tone = change > 0 ? "text-good" : change < 0 ? "text-bad" : "text-muted";

  const start = Date.parse(first.date);
  const span = Date.parse(last.date) - start || 1;
  const points = history
    .map((p) => {
      const x = PAD + ((Date.parse(p.date) - start) / span) * (W - PAD * 2);
      const y = max === min ? H / 2 : H - PAD - ((p.price - min) / (max - min)) * (H - PAD * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <span className="text-xs text-muted">{label}</span>
        <span className={`text-xs font-semibold ${tone}`}>
          {change > 0 ? "▲" : change < 0 ? "▼" : "•"} {money(Math.abs(change))} ({Math.abs(pct).toFixed(1)}%)
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full ${tone}`}
        role="img"
        aria-label={`${label}: ${money(first.price)} on ${day(first.date)} to ${money(last.price)} on ${day(last.date)}`}
      >
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between text-[10px] text-muted">
        <span>{day(first.date)}</span>
        <span>
          Low {money(min)} · High {money(max)}
        </span>
        <span>{day(last.date)}</span>
      </div>
    </div>
  );
}
