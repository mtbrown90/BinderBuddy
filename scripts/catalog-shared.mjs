// Bits the catalog sync and the price backfill both need.
import fs from "node:fs";

export const USER_AGENT = "BinderBuddy-catalog-sync/1.0";

const envFile = fs.existsSync(".env.local")
  ? Object.fromEntries(
      fs
        .readFileSync(".env.local", "utf8")
        .split("\n")
        .filter((l) => l.includes("=") && !l.startsWith("#"))
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()])
    )
  : {};
export const env = { ...envFile, ...process.env };

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// TCGplayer's print names -> the labels the app has always saved.
const VARIATION_LABELS = { "Reverse Holofoil": "Reverse Holo", "1st Edition": "1stEdition" };
export const label = (subTypeName) => VARIATION_LABELS[subTypeName] ?? subTypeName ?? "Normal";
