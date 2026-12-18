"use client";

import { useEffect, useRef, useState } from "react";
import type { PricePoint } from "@/lib/catalog";

const H = 190;
// Room around the plot for the dollar labels (left) and month labels (bottom).
const PAD_L = 48;
const PAD_R = 16;
const PAD_T = 10;
const PAD_B = 24;
const DAY = 24 * 60 * 60 * 1000;
const RANGES = [
  { label: "3M", days: 92 },
  { label: "1Y", days: 365 },
  { label: "All", days: Infinity },
];

const money = (n: number) => `$${n.toFixed(2)}`;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit", timeZone: "UTC" });
const fullDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// Round tick values (e.g. $0, $500, $1,000) that cover min..max.
function niceTicks(min: number, max: number, count = 4) {
  let lo = min;
  let hi = max;
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.05 || 1;
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  let start = Math.floor(lo / step) * step;
  if (min >= 0) start = Math.max(0, start);
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let i = 0; i <= Math.round((end - start) / step); i++) ticks.push(Number((start + i * step).toFixed(6)));
  return { ticks, step };
}

// The first of each month between two times (UTC).
function monthStarts(from: number, to: number) {
  const d = new Date(from);
  const year = d.getUTCFullYear();
  let month = d.getUTCMonth();
  const out: number[] = [];
  for (let t = Date.UTC(year, month, 1); t <= to; t = Date.UTC(year, ++month, 1)) {
    if (t >= from) out.push(t);
  }
  return out;
}

const monthLabel = (t: number) => {
  const d = new Date(t);
  return `${d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} '${String(d.getUTCFullYear()).slice(2)}`;
};

// Index of the point closest to a time, by binary search (points are sorted by date).
function nearest(points: PricePoint[], time: number) {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (Date.parse(points[mid].date) < time) lo = mid;
    else hi = mid;
  }
  return Math.abs(Date.parse(points[lo].date) - time) <= Math.abs(Date.parse(points[hi].date) - time) ? lo : hi;
}

// Stock-ticker style: one line, green or red by the change across the range.
export default function PriceChart({ history }: { history: PricePoint[] }) {
  const [range, setRange] = useState("All");
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  // Draw at the real pixel width so the labels stay a readable size.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watcher.observe(el);
    return () => watcher.disconnect();
  });

  const end = history.length ? Date.parse(history[history.length - 1].date) : 0;
  const window = RANGES.find((r) => r.label === range)!.days * DAY;
  const points = history.filter((p) => end - Date.parse(p.date) <= window);

  const buttons = (
    <div className="flex gap-1">
      {RANGES.map((r) => (
        <button
          key={r.label}
          onClick={() => {
            setRange(r.label);
            setHover(null);
          }}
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
  const plotW = Math.max(width - PAD_L - PAD_R, 1);
  const plotH = H - PAD_T - PAD_B;

  // The dollar axis runs between round numbers, so the gridlines sit on them.
  const { ticks: yTicks, step } = niceTicks(min, max);
  const yMin = yTicks[0];
  const yMax = yTicks[yTicks.length - 1];
  const yLabel = (n: number) =>
    step >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : money(n);
  const toX = (time: number) => PAD_L + ((time - start) / span) * plotW;
  const toY = (price: number) => PAD_T + plotH - ((price - yMin) / (yMax - yMin || 1)) * plotH;
  const xy = (p: PricePoint) => ({ x: toX(Date.parse(p.date)), y: toY(p.price) });

  // A label for the first of each month, thinned out so they never overlap.
  const months = monthStarts(start, end).filter((t) => toX(t) <= PAD_L + plotW - 16);
  const every = Math.max(1, Math.ceil(months.length / Math.max(2, Math.floor(plotW / 64))));
  const xTicks =
    months.length >= 2
      ? months.filter((_, i) => i % every === 0).map((t) => ({ x: toX(t), text: monthLabel(t) }))
      : [start, start + span / 2, end].map((t) => ({ x: toX(t), text: day(new Date(t).toISOString()) }));

  // Break the line where data is missing, rather than drawing across the gap
  // as if the price had moved in a straight line.
  const segments: PricePoint[][] = [];
  points.forEach((p, i) => {
    if (i === 0 || Date.parse(p.date) - Date.parse(points[i - 1].date) > 21 * DAY) segments.push([]);
    segments[segments.length - 1].push(p);
  });

  const picked = hover !== null ? points[hover] : undefined;
  const pickedXY = picked ? xy(picked) : undefined;

  const track = (clientX: number, left: number) => {
    const time = start + ((clientX - left - PAD_L) / plotW) * span;
    setHover(nearest(points, Math.min(Math.max(time, start), end)));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        {buttons}
        <span className={`text-xs font-semibold ${tone}`}>
          {change > 0 ? "▲" : change < 0 ? "▼" : "•"} {money(Math.abs(change))} ({Math.abs(pct).toFixed(1)}%)
        </span>
      </div>
      <div ref={box} className="relative" style={{ height: H }}>
        {width > 0 && (
          <svg
            width={width}
            height={H}
            className="block select-none"
            style={{ touchAction: "pan-y" }}
            role="img"
            aria-label={`Price from ${money(first.price)} on ${day(first.date)} to ${money(last.price)} on ${day(last.date)}`}
            onPointerMove={(e) => track(e.clientX, e.currentTarget.getBoundingClientRect().left)}
            onPointerDown={(e) => track(e.clientX, e.currentTarget.getBoundingClientRect().left)}
            onPointerLeave={() => setHover(null)}
          >
            {yTicks.map((v) => (
              <g key={v} className="text-muted">
                <line
                  x1={PAD_L}
                  x2={PAD_L + plotW}
                  y1={toY(v)}
                  y2={toY(v)}
                  stroke="currentColor"
                  strokeOpacity="0.18"
                  strokeDasharray="2 3"
                />
                <text x={PAD_L - 6} y={toY(v)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="currentColor">
                  {yLabel(v)}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text
                key={t.x}
                x={t.x}
                y={H - 7}
                textAnchor="middle"
                fontSize="10"
                fill="currentColor"
                className="text-muted"
              >
                {t.text}
              </text>
            ))}
            <g className={tone}>
              {segments.map((s) =>
                s.length === 1 ? (
                  <circle key={s[0].date} cx={xy(s[0]).x} cy={xy(s[0]).y} r="2.5" fill="currentColor" />
                ) : (
                  <polyline
                    key={s[0].date}
                    points={s.map((p) => `${xy(p).x.toFixed(1)},${xy(p).y.toFixed(1)}`).join(" ")}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />
                )
              )}
              {pickedXY && (
                <>
                  <line
                    x1={pickedXY.x}
                    x2={pickedXY.x}
                    y1={PAD_T}
                    y2={PAD_T + plotH}
                    stroke="currentColor"
                    strokeOpacity="0.4"
                    strokeDasharray="3 3"
                  />
                  <circle cx={pickedXY.x} cy={pickedXY.y} r="4" fill="currentColor" stroke="#0f1019" strokeWidth="2" />
                </>
              )}
            </g>
          </svg>
        )}
        {picked && pickedXY && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-border bg-panel-2 px-2.5 py-1.5 text-center shadow-lg"
            style={{
              left: Math.min(Math.max(pickedXY.x, 56), Math.max(width - 56, 56)),
              top: Math.max(0, pickedXY.y - 54),
              transform: "translateX(-50%)",
            }}
          >
            <div className="text-[10px] text-muted whitespace-nowrap">{fullDay(picked.date)}</div>
            <div className="text-sm font-semibold text-ink">{money(picked.price)}</div>
          </div>
        )}
      </div>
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
