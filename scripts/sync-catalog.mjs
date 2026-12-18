// Builds the card catalog from TCGdex (cards) + TCGCSV (variations, prices,
// promos) and compares it with what's already saved in the app.
//
//   node scripts/sync-catalog.mjs           dry run: build and compare only
//   node scripts/sync-catalog.mjs --write   also upsert into catalog_* tables
//
// TCGCSV updates once a day and asks for at most one sync a day, with a
// custom User-Agent and a pause between requests. While iterating, set
// CATALOG_CACHE to a folder to reuse downloads.
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { USER_AGENT, env, label, sleep } from "./catalog-shared.mjs";

const WRITE = process.argv.includes("--write");
const CACHE = process.env.CATALOG_CACHE;

async function fetchJson(url, options = {}, attempts = 6) {
  const key = CACHE && path.join(CACHE, Buffer.from(url + (options.body ?? "")).toString("base64url").slice(-120));
  if (key && fs.existsSync(key)) return JSON.parse(fs.readFileSync(key, "utf8"));
  for (let i = 1; ; i++) {
    const res = await fetch(url, { ...options, headers: { "User-Agent": USER_AGENT, ...options.headers } }).catch(
      () => null
    );
    if (res?.ok) {
      const json = await res.json();
      if (key) fs.writeFileSync(key, JSON.stringify(json));
      return json;
    }
    if (i >= attempts) throw new Error(`${url} failed (${res?.status ?? "network"})`);
    await sleep(1000 * i);
  }
}

// ---------- TCGdex ----------

async function tcgdex(query) {
  const json = await fetchJson("https://api.tcgdex.net/v2/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (json.errors) throw new Error("TCGdex: " + json.errors[0].message);
  return json.data;
}

const { sets: allSets } = await tcgdex(
  "{ sets { id name releaseDate logo symbol cardCount { official total } serie { name } } }"
);
// The "Pocket" series is the phone game, not physical cards.
const dexSets = allSets.filter((s) => !/pocket/i.test(s.serie?.name ?? ""));
const dexSetIds = new Set(dexSets.map((s) => s.id));
const { cards: allCards } = await tcgdex(
  "{ cards { id localId name rarity illustrator types category image set { id } } }"
);
const dexCards = allCards.filter((c) => dexSetIds.has(c.set.id));

// ---------- TCGCSV ----------

async function csv(pathname) {
  await sleep(CACHE ? 0 : 110);
  return (await fetchJson("https://tcgcsv.com" + pathname)).results;
}

const groups = await csv("/tcgplayer/3/groups");
for (const g of groups) {
  const products = await csv(`/tcgplayer/3/${g.groupId}/products`);
  const prices = await csv(`/tcgplayer/3/${g.groupId}/prices`);
  const byProduct = new Map();
  for (const p of prices) byProduct.set(p.productId, [...(byProduct.get(p.productId) ?? []), p]);
  g.prices = prices;
  g.sealed = products
    .filter((p) => !p.extendedData?.some((e) => e.name === "Number") && !/code card/i.test(p.name))
    .map((p) => ({ ...p, prices: byProduct.get(p.productId) ?? [] }));
  g.cards = products.flatMap((p) => {
    const ext = Object.fromEntries((p.extendedData ?? []).map((e) => [e.name, e.value]));
    return ext.Number ? [{ ...p, ext, prices: byProduct.get(p.productId) ?? [] }] : []; // no number = sealed
  });
}

// ---------- Matching ----------

const clean = (s) =>
  s
    .toLowerCase()
    .replace(/[★☆]/g, "star")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
// "075/131" -> "75", "H07" -> "H7" (e-Card holos), "TG01" and "101a" stay.
const number = (s) => String(s).split("/")[0].trim().replace(/^(H?)0+(?=\d)/, "$1");
const numberKey = (s) => number(s).toLowerCase().replace(/^([a-z]+)0+(?=\d)/, "$1");

// Existing ids come from pokemontcg.io; keep using them.
const setMap = JSON.parse(fs.readFileSync("src/lib/tcgdexSetMap.json", "utf8"));
const legacySetFor = new Map();
for (const [legacy, dex] of Object.entries(setMap)) if (!legacySetFor.has(dex)) legacySetFor.set(dex, legacy);
const setId = (dex) => legacySetFor.get(dex) ?? dex;
// The two reprint sets were numbered differently, so their ids are listed
// one by one (old id -> TCGdex id), as are alternate arts only TCGplayer
// lists (old id -> "tcgplayer:<product id>").
const idOverrides = JSON.parse(fs.readFileSync("src/lib/catalogIdOverrides.json", "utf8"));
const oldIdFor = new Map(Object.entries(idOverrides).map(([old, dex]) => [dex, old]));

// TCGplayer set names that don't match TCGdex's by name alone. Trainer kits
// are one TCGplayer group but two TCGdex sets (one per half-deck).
const groupAlias = {
  megaevolutionpromo: "mep",
  scarletvioletpromocards: "svp",
  swordshieldpromocards: "swshp",
  smpromos: "smp",
  smbaseset: "sm1",
  xypromos: "xyp",
  xybaseset: "xy1",
  blackwhitepromos: "bwp",
  hgsspromos: "hgssp",
  diamondpearlpromos: "dpp",
  nintendopromos: "np",
  wotcpromo: "basep",
  bestofpromos: "bog",
  rumble: "ru1",
  expedition: "ecard1",
  scarletviolet151: "sv03.5",
  scarletvioletenergies: "sve",
  megaevolutionenergies: "mee",
  "30thcelebrationclassiccollection": "30th-c",
  crownzenithgalariangallery: "swsh12.5gg",
  shiningfatesshinyvault: "swsh4.5sv",
  hiddenfatesshinyvault: "sma",
  generationsradiantcollection: "g1",
  legendarytreasuresradiantcollection: "bw11",
  mcdonalds25thanniversarypromos: "2021swsh",
  basesetshadowless: null,
  dptrainerkitmanaphylucario: ["tk-dp-m", "tk-dp-l"],
  hgsstrainerkitgyaradosraichu: ["tk-hs-g", "tk-hs-r"],
  bwtrainerkitexcadrillzoroark: ["tk-bw-e", "tk-bw-z"],
  xytrainerkitsylveonnoivern: ["tk-xy-sy", "tk-xy-n"],
  xytrainerkitbisharpwigglytuff: ["tk-xy-b", "tk-xy-w"],
  xytrainerkitlatiaslatios: ["tk-xy-latia", "tk-xy-latio"],
  xytrainerkitpikachulibresuicune: ["tk-xy-p", "tk-xy-su"],
  smtrainerkitlycanrocalolanraichu: ["tk-sm-l", "tk-sm-r"],
  extrainerkit1latiaslatios: ["tk-ex-latia", "tk-ex-latio"],
  extrainerkit2plusleminun: ["tk-ex-p", "tk-ex-m"],
};
const dexByName = new Map(dexSets.map((s) => [clean(s.name.replace(/&|\band\b/gi, "")), s.id]));
function dexSetsForGroup(group) {
  const name = clean(group.name.replace(/^[A-Z0-9]+:\s*|^(SM|XY|EX)\s*-?\s+(?!Trainer|Base|Promos)/, "").replace(/&|\band\b/gi, ""));
  const mcd = name.match(/^mcdonaldspromos(\d{4})$/);
  const found =
    name in groupAlias
      ? groupAlias[name]
      : mcd
        ? dexByName.get("mcdonaldscollection" + mcd[1])
        : (dexByName.get(name) ?? dexByName.get(name.replace(/baseset$/, "")));
  return [found ?? []].flat().filter((id) => dexSetIds.has(id));
}

// Labels as the app has always saved them, so owned cards still match.
// Sets that had no prices when people added their cards, so every card was
// saved as "Normal". Keep that label so those stay marked as owned.
const KEEP_NORMAL = new Set(["me55", "me55c"]);
function variations(product, set) {
  const list = (product?.prices ?? []).map((p) => ({
    label: label(p.subTypeName),
    marketPrice: p.marketPrice ?? p.midPrice ?? null,
  }));
  if (list.length === 1 && KEEP_NORMAL.has(set)) list[0].label = "Normal";
  return list.length ? list : [{ label: "Normal", marketPrice: null }];
}

const productImage = (p) => p?.imageUrl?.replace("_200w", "_400w") ?? null;
const displayName = (p) => p.name.replace(/\s+-\s+[A-Za-z]*\d+[a-z]?(\/\s*[A-Za-z]*\d+)?/, "").replace(/\s*\[[^\]]*\]/, "");
const VARIANT_NAME = /\((?=[^)]*(pattern|holo|stamp|exclusive|r us|promo|league|20\d\d))[^)]*\)/i;
const VARIANT_GROUP = /miscellaneous|deck exclusive|prize pack|world championship/i;

const catalogSets = new Map();
for (const s of dexSets) {
  catalogSets.set(setId(s.id), {
    id: setId(s.id),
    name: s.name,
    series: s.serie?.name ?? null,
    release_date: s.releaseDate ?? null,
    printed_total: s.cardCount?.official ?? null,
    total: s.cardCount?.total ?? null,
    logo_url: s.logo ? `${s.logo}.png` : null,
    symbol_url: s.symbol ? `${s.symbol}.png` : null,
  });
}

const catalog = new Map();
const byDexSetNumber = new Map();
for (const c of dexCards) {
  const set = setId(c.set.id);
  const reprint = set === "me55c" || set === "cel25c";
  const card = {
    // Reprint cards not in the old list take the new id, never an old number.
    id: oldIdFor.get(c.id) ?? (reprint ? c.id : `${set}-${number(c.localId)}`),
    set_id: set,
    name: c.name,
    number: number(c.localId),
    rarity: c.rarity ?? null,
    artist: c.illustrator ?? null,
    types: c.types ?? [],
    supertype: c.category ?? null,
    image_small: c.image ? `${c.image}/low.png` : null,
    image_large: c.image ? `${c.image}/high.png` : null,
    tcgplayer_id: null,
    variations: variations(null, set),
    is_variant: false,
  };
  catalog.set(card.id, card);
  const key = `${c.set.id}|${numberKey(c.localId)}`;
  byDexSetNumber.set(key, [...(byDexSetNumber.get(key) ?? []), card]);
}

function productCard(p, set, id, variant) {
  return {
    id,
    set_id: set,
    name: displayName(p),
    number: number(p.ext.Number),
    rarity: p.ext.Rarity ?? null,
    artist: null,
    types: p.ext["Card Type"] ? p.ext["Card Type"].split("/") : [],
    supertype: null,
    image_small: p.imageUrl ?? null,
    image_large: productImage(p),
    tcgplayer_id: p.productId,
    variations: variations(p, set),
    is_variant: variant,
  };
}

const matchedSets = new Set();
for (const g of groups) {
  if (!g.cards.length) continue;
  const dexIds = dexSetsForGroup(g);
  const set = dexIds.length ? setId(dexIds[0]) : `tp-${g.groupId}`;
  if (!catalogSets.has(set)) {
    catalogSets.set(set, {
      id: set,
      name: g.name,
      series: "Promos & extras",
      release_date: g.publishedOn?.slice(0, 10) ?? null,
      printed_total: null,
      total: g.cards.length,
      logo_url: null,
      symbol_url: null,
    });
  } else dexIds.forEach((id) => matchedSets.add(id));

  // Plain names first, so the plain product becomes the card itself and
  // "(Poke Ball Pattern)"-style ones become its variants.
  const ordered = [...g.cards].sort((a, b) => Number(/\(/.test(a.name)) - Number(/\(/.test(b.name)));
  const claimed = new Set();
  for (const p of ordered) {
    const base = clean(displayName(p).replace(/\s*\([^)]*\)/g, ""));
    // Reprint products carry the original card's number, so match on name.
    const candidates =
      set === "me55c" || set === "cel25c"
        ? [...catalog.values()].filter((c) => c.set_id === set)
        : dexIds.flatMap((d) => byDexSetNumber.get(`${d}|${numberKey(p.ext.Number)}`) ?? []);
    const match = candidates.find((c) => base.startsWith(clean(c.name).slice(0, 4)) && !claimed.has(c.id));
    const variant = VARIANT_NAME.test(p.name) || VARIANT_GROUP.test(g.name);
    if (match) {
      claimed.add(match.id);
      match.tcgplayer_id = p.productId;
      match.variations = variations(p, match.set_id);
      match.image_small ??= p.imageUrl ?? null;
      match.image_large ??= productImage(p);
    } else {
      const wanted = `${set}-${number(p.ext.Number)}`;
      const free = !set.startsWith("tp-") && !variant && !catalog.has(wanted);
      const id = oldIdFor.get(`tcgplayer:${p.productId}`) ?? (free ? wanted : `tp${p.productId}`);
      catalog.set(id, productCard(p, set, id, variant));
    }
  }
}

const sealed = groups.flatMap((g) => {
  const dexIds = dexSetsForGroup(g);
  const set = dexIds.length ? setId(dexIds[0]) : `tp-${g.groupId}`;
  return g.sealed.map((p) => ({
    product_id: p.productId,
    set_id: catalogSets.has(set) ? set : null,
    name: p.name,
    image: productImage(p),
    market_price: variations(p)[0].marketPrice,
  }));
});

// ---------- Compare with what the app has saved ----------

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const saved = [];
for (const table of ["collection_entries", "master_set_cards"]) {
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(table)
      .select("external_card_id, card_name, variation_type")
      .eq("external_source", "pokemontcg.io")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    saved.push(...data);
    if (data.length < 1000) break;
  }
}

// Any print label someone already saved stays available on that card, so
// nothing they own can show as unowned after the switch.
let keptLabels = 0;
for (const row of saved) {
  const card = catalog.get(row.external_card_id);
  if (!card || card.variations.some((v) => v.label.toLowerCase() === row.variation_type.toLowerCase())) continue;
  const only = card.variations.length === 1 ? card.variations[0] : null;
  if (only && !saved.some((r) => r.external_card_id === card.id && r.variation_type === only.label))
    only.label = row.variation_type;
  else card.variations.push({ label: row.variation_type, marketPrice: null });
  keptLabels++;
}

const missingCard = new Map();
const wrongName = new Map();
const missingLabel = new Map();
const ids = new Set();
for (const row of saved) {
  ids.add(row.external_card_id);
  const card = catalog.get(row.external_card_id);
  if (!card) missingCard.set(row.external_card_id, row.card_name);
  else if (clean(card.name).slice(0, 4) !== clean(row.card_name).slice(0, 4))
    wrongName.set(row.external_card_id, `${row.card_name} -> ${card.name}`);
  else if (!card.variations.some((v) => v.label.toLowerCase() === row.variation_type.toLowerCase()))
    missingLabel.set(
      `${row.external_card_id} ${row.variation_type}`,
      card.variations.map((v) => v.label).join("/")
    );
}

const dexUnmatched = dexSets.filter((s) => !matchedSets.has(s.id)).map((s) => `${s.id} ${s.name}`);
const all = [...catalog.values()];
console.log(`sealed products: ${sealed.length}`);
console.log(`catalog: ${catalogSets.size} sets, ${all.length} cards (${all.filter((c) => c.is_variant).length} variants)`);
console.log(`no image: ${all.filter((c) => !c.image_small).length} | no price: ${all.filter((c) => c.variations.every((v) => v.marketPrice == null)).length}`);
console.log(`TCGdex sets without a price source: ${dexUnmatched.length}: ${dexUnmatched.join("; ")}`);
console.log(`saved print labels carried over: ${keptLabels}`);
console.log(`saved cards: ${ids.size} | missing: ${missingCard.size} | wrong card: ${wrongName.size} | variation missing: ${missingLabel.size}`);
console.log("missing:", [...missingCard].slice(0, 30).map(([k, v]) => `${k} ${v}`).join("; "));
console.log("wrong card:", [...wrongName].slice(0, 30).map(([k, v]) => `${k} ${v}`).join("; "));
console.log("variation missing:", [...missingLabel].slice(0, 30).map(([k, v]) => `${k} (has ${v})`).join("; "));

// ---------- Write ----------

if (WRITE) {
  // A source that answers with much less than usual must not overwrite a
  // good catalog; fail loudly instead.
  if (all.length < 25000 || sealed.length < 3000) {
    throw new Error(`Too little data (${all.length} cards, ${sealed.length} sealed); nothing written.`);
  }

  const stamp = new Date().toISOString();
  for (const [table, rows] of [
    ["catalog_sets", [...catalogSets.values()]],
    ["catalog_cards", all],
    ["catalog_sealed", sealed],
  ]) {
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((r) => ({ ...r, updated_at: stamp }));
      const { error } = await db.from(table).upsert(chunk);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
    console.log(`wrote ${rows.length} rows to ${table}`);
  }

  // Today's point on every price series. TCGCSV says when it last updated.
  const updated = await (
    await fetch("https://tcgcsv.com/last-updated.txt", { headers: { "User-Agent": USER_AGENT } })
  ).text();
  const day = new Date(updated.trim()).toISOString().slice(0, 10);
  const points = groups.flatMap((g) =>
    g.prices
      .filter((p) => p.marketPrice != null)
      .map((p) => ({ id: p.productId, label: label(p.subTypeName), price: p.marketPrice }))
  );
  // One row per series, or a single insert would conflict with itself.
  const unique = [...new Map(points.map((p) => [`${p.id}|${p.label}`, p])).values()];
  for (let i = 0; i < unique.length; i += 2000) {
    const { error } = await db.rpc("append_prices", { p_day: day, p_rows: unique.slice(i, i + 2000) });
    if (error) throw new Error("append_prices: " + error.message);
  }
  console.log(`added ${unique.length} price points for ${day}`);

  // Trim old history a slice of products at a time: the whole table at once
  // runs past Supabase's statement time limit. The slices leave no gaps, so
  // products no longer listed are trimmed too.
  const ids = [...new Set(unique.map((p) => p.id))].sort((a, b) => a - b);
  const SLICE = 1000;
  let trimmed = 0;
  for (let i = 0; i < ids.length; i += SLICE) {
    const { data, error } = await db.rpc("thin_price_history", {
      p_from: i === 0 ? 0 : ids[i],
      p_to: i + SLICE < ids.length ? ids[i + SLICE] - 1 : 2147483647,
    });
    if (error) throw new Error("thin_price_history: " + error.message);
    trimmed += data;
  }
  console.log(`trimmed old history on ${trimmed} price series`);
}
