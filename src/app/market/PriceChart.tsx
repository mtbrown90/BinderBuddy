"use client";

import { useState } from "react";
import type { PricePoint } from "@/lib/catalog";

const W = 320;
const H = 110;
const PAD = 6;
const DAY = 24 * 60 * 60 * 1000;
const RANGES = [
  { label: "3M", days: 92 },
  { label: "1Y", days: 365 },
  { label: "All", days: Infinity },
];

const money = (n: number) => `$${n.toFixed(2)}`;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit", timeZone: "UTC" });

// Stock-ticker style: one line, green or red by the change across the range.
export default function PriceChart({ history }: { history: PricePoint[] }) {
  const [range, setRange] = useState("All");
  const end = history.length ? Date.parse(history[history.length - 1].date) : 0;
  const window = RANGES.find((r) => r.label === range)!.days * DAY;
  const points = history.filter((p) => end - Date.parse(p.date) <= window);

  const buttons = (
    <div className="flex gap-1">
      {RANGES.map((r) => (
        <button
          key={r.label}
          onClick={() => setRange(r.label)}
          className={`text-[11px] rounded-full px-2.5 py-1 border ${
            r.label === range ? "border-border bg-panel-2 text-ink" : "border-transparent text-muted"
          }`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );

  if (points.length < 2) {
    return (
      <div className="flex flex-col gap-2">
        {buttons}
        <p className="text-xs text-muted">Not enough price history in this range for a chart.</p>
      </div>
    );
  }

  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const first = points[0];
  const last = points[points.length - 1];
  const change = last.price - first.price;
  const pct = first.price ? (change / first.price) * 100 : 0;
  const tone = change > 0 ? "text-good" : change < 0 ? "text-bad" : "text-muted";

  const start = Date.parse(first.date);
  const span = end - start || 1;
  const xy = (p: PricePoint) => ({
    x: PAD + ((Date.parse(p.date) - start) / span) * (W - PAD * 2),
    y: max === min ? H / 2 : H - PAD - ((p.price - min) / (max - min)) * (H - PAD * 2),
  });

  // Break the line where data is missing, rather than drawing across the gap
  // as if the price had moved in a straight line.
  const segments: PricePoint[][] = [];
  points.forEach((p, i) => {
    if (i === 0 || Date.parse(p.date) - Date.parse(points[i - 1].date) > 21 * DAY) segments.push([]);
    segments[segments.length - 1].push(p);
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        {buttons}
        <span className={`text-xs font-semibold ${tone}`}>
          {change > 0 ? "▲" : change < 0 ? "▼" : "•"} {money(Math.abs(change))} ({Math.abs(pct).toFixed(1)}%)
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full ${tone}`}
        role="img"
        aria-label={`Price from ${money(first.price)} on ${day(first.date)} to ${money(last.price)} on ${day(last.date)}`}
      >
        {segments.map((s) =>
          s.length === 1 ? (
            <circle key={s[0].date} cx={xy(s[0]).x} cy={xy(s[0]).y} r="2.5" fill="currentColor" />
          ) : (
            <polyline
              key={s[0].date}
              points={s.map((p) => `${xy(p).x.toFixed(1)},${xy(p).y.toFixed(1)}`).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          )
        )}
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
