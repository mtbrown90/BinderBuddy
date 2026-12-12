// One-time load of price history from TCGCSV's daily archives (about 2 MB
// each): weekly points since February 2024, daily for the last 90 days.
//
//   node scripts/backfill-prices.mjs           dry run: download and measure
//   node scripts/backfill-prices.mjs --write   also load price_history
//
// TCGCSV asks that archives are never downloaded twice, so they're kept in
// ~/.cache/binderbuddy-tcgcsv and reused, and that requests are at least 5
// seconds apart. Add --download-only to fetch without processing; a run cut
// short picks up where it left off. --no-download processes only what's saved.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { USER_AGENT, env, label, sleep } from "./catalog-shared.mjs";

const WRITE = process.argv.includes("--write");
const DOWNLOAD_ONLY = process.argv.includes("--download-only");
const NO_DOWNLOAD = process.argv.includes("--no-download");
// Stops a run before a tool's ten-minute limit; rerun for the rest.
const MAX_DOWNLOADS = 90;
const GAP = 5500;
const SEVEN_ZIP = "C:\\Program Files\\7-Zip\\7z.exe";
const CACHE = path.join(os.homedir(), ".cache", "binderbuddy-tcgcsv");
const DAY = 24 * 60 * 60 * 1000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

const today = Date.parse(iso(Date.now()));
const dailyFrom = today - 90 * DAY;
const dates = [];
// 2024-02-08, the first archive, is a Thursday; thinning keeps Thursdays too.
for (let t = Date.parse("2024-02-08"); t < dailyFrom; t += 7 * DAY) dates.push(iso(t));
for (let t = dailyFrom; t < today; t += DAY) dates.push(iso(t));

fs.mkdirSync(CACHE, { recursive: true });
const series = new Map(); // "productId|label" -> { days: [], prices: [] }
let missing = 0;
const unreadable = [];

const archiveFor = (day) => path.join(CACHE, `prices-${day}.ppmd.7z`);

let downloads = 0;
let refused = false;
for (const day of dates) {
  if (fs.existsSync(archiveFor(day))) continue;
  if (NO_DOWNLOAD || refused || downloads >= MAX_DOWNLOADS) break;
  for (let attempt = 1; ; attempt++) {
    await sleep(attempt === 1 ? GAP : 60_000);
    const res = await fetch(`https://tcgcsv.com/archive/tcgplayer/prices-${day}.ppmd.7z`, {
      headers: { "User-Agent": USER_AGENT },
    });
    if (res.ok) {
      fs.writeFileSync(archiveFor(day), Buffer.from(await res.arrayBuffer()));
      downloads++;
      break;
    }
    if (res.status !== 429) break; // that day just isn't there
    if (attempt >= 3) {
      refused = true; // still limited: stop asking
      break;
    }
  }
}
const waiting = dates.filter((day) => !fs.existsSync(archiveFor(day))).length;
console.log(`downloaded ${downloads} | still to fetch: ${waiting}${refused ? " | stopped: rate limited" : ""}`);
if (DOWNLOAD_ONLY) process.exit(0);

for (const day of dates) {
  const archive = archiveFor(day);
  if (!fs.existsSync(archive)) {
    missing++;
    continue;
  }

  const out = fs.mkdtempSync(path.join(os.tmpdir(), "prices-"));
  try {
    if (process.platform === "win32" && !fs.existsSync(SEVEN_ZIP)) {
    // Windows' own tar reads 7z; the one Git Bash puts first on PATH doesn't.
    execFileSync("C:\\Windows\\System32\\tar.exe", ["-xf", archive, "-C", out, "--include", "*/3/*"], {
        stdio: "ignore",
      });
    } else {
      execFileSync(process.platform === "win32" ? SEVEN_ZIP : "7z", ["x", "-y", `-o${out}`, archive, `${day}/3/*`], { stdio: "ignore" });
    }
  } catch {
    // Windows' tar fails to decode the odd archive. One lost day barely shows
    // on a chart, so note it and carry on (7-Zip reads them all).
    unreadable.push(day);
    fs.rmSync(out, { recursive: true, force: true });
    continue;
  }
  const pokemon = path.join(out, day, "3"); // category 3 is Pokémon
  for (const group of fs.readdirSync(pokemon)) {
    const { results } = JSON.parse(fs.readFileSync(path.join(pokemon, group, "prices"), "utf8"));
    for (const p of results) {
      if (p.marketPrice == null) continue;
      const key = `${p.productId}|${label(p.subTypeName)}`;
      const s = series.get(key) ?? { days: [], prices: [] };
      if (s.days.at(-1) === day) continue;
      s.days.push(day);
      s.prices.push(p.marketPrice);
      series.set(key, s);
    }
  }
  fs.rmSync(out, { recursive: true, force: true });
}

const points = [...series.values()].reduce((n, s) => n + s.days.length, 0);
console.log(`unreadable: ${unreadable.length}${unreadable.length ? " (" + unreadable.join(", ") + ")" : ""}`);
console.log(`archives: ${dates.length - missing - unreadable.length} of ${dates.length} | series: ${series.size} | points: ${points}`);
// 4 bytes a date + 4 a price, plus roughly 120 per row for headers and index.
console.log(`estimated table size: ${Math.round((points * 8 + series.size * 120) / 1e6)} MB`);

if (WRITE) {
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const rows = [...series].map(([key, s]) => {
    const [product_id, name] = key.split("|");
    return { product_id: Number(product_id), label: name, ...s };
  });
  // Merge with what's there, so this can be rerun as more archives arrive
  // without dropping points the daily sync has added.
  const existing = new Map();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("price_history")
      .select("product_id, label, days, prices")
      .order("product_id")
      .order("label")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data) existing.set(`${r.product_id}|${r.label}`, r);
    if (data.length < 1000) break;
  }
  for (const row of rows) {
    const old = existing.get(`${row.product_id}|${row.label}`);
    if (!old) continue;
    const byDay = new Map(old.days.map((d, i) => [d, old.prices[i]]));
    row.days.forEach((d, i) => byDay.set(d, row.prices[i]));
    row.days = [...byDay.keys()].sort();
    row.prices = row.days.map((d) => byDay.get(d));
  }

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("price_history").upsert(rows.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  console.log(`wrote ${rows.length} series`);
}
