import { keywordQuery } from "@/lib/cardKeywords";

// Thin wrapper around the pokemontcg.io v2 REST API. Server-side only
// (uses the API key, and Next.js will cache these fetches).
const BASE_URL = "https://api.pokemontcg.io/v2";

export type PokemonSet = {
  id: string;
  name: string;
  series: string;
  printedTotal: number;
  total: number;
  releaseDate: string;
  images: { symbol: string; logo: string };
};

export type PokemonCardPrices = Record<
  string,
  { low?: number; mid?: number; high?: number; market?: number; directLow?: number }
>;

export type PokemonCard = {
  id: string;
  name: string;
  number: string;
  rarity?: string;
  artist?: string;
  supertype: string;
  set: { id: string; name: string; printedTotal: number };
  images: { small: string; large: string };
  tcgplayer?: { url?: string; updatedAt?: string; prices?: PokemonCardPrices };
  cardmarket?: { url?: string; updatedAt?: string; prices?: Record<string, number> };
};

function headers() {
  const key = process.env.POKEMONTCG_API_KEY;
  return key ? { "X-Api-Key": key } : undefined;
}

// pokemontcg.io is prone to 5xx blips that can run for several seconds —
// larger sets (e.g. Cosmic Eclipse, 236+ cards) are hit hardest, sometimes
// throwing a run of 500s before a slow-but-successful response finally
// lands. A short 2-retry budget gives up well before that clears, so this
// retries more persistently with a growing backoff; a 4xx means the
// request itself is wrong, so those fail immediately.
const MAX_ATTEMPTS = 5;

async function getRaw(path: string, attempt = 1): Promise<{ data: unknown[]; totalCount: number }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: headers(),
    next: { revalidate: 60 * 60 * 12 }, // 12h cache — card catalogs rarely change
  });
  if (!res.ok) {
    if (res.status >= 500 && attempt < MAX_ATTEMPTS) {
      await new Promise((r) => setTimeout(r, 500 * attempt));
      return getRaw(path, attempt + 1);
    }
    throw new Error(`pokemontcg.io request failed: ${res.status} ${path}`);
  }
  return res.json();
}

async function get<T>(path: string): Promise<T> {
  const json = await getRaw(path);
  return json.data as T;
}

export async function listSets(): Promise<PokemonSet[]> {
  const sets = await get<PokemonSet[]>("/sets?orderBy=-releaseDate&pageSize=250");
  return sets;
}

export async function getSet(id: string): Promise<PokemonSet> {
  return get<PokemonSet>(`/sets/${id}`);
}

export async function listCardsInSet(setId: string): Promise<PokemonCard[]> {
  const pageSize = 250;
  const q = `set.id:${encodeURIComponent(setId)}`;
  const all: PokemonCard[] = [];

  for (let page = 1; page <= 20; page++) {
    // Ordered by id, not number: number ties aren't stable across pages, which
    // repeated some cards and dropped others in sets over 250. Callers sort.
    const json = await getRaw(`/cards?q=${q}&orderBy=id&pageSize=${pageSize}&page=${page}`);
    const batch = json.data as PokemonCard[];
    all.push(...batch);
    if (batch.length < pageSize || all.length >= json.totalCount) break;
  }

  return all;
}

export async function getCard(id: string): Promise<PokemonCard> {
  return get<PokemonCard>(`/cards/${id}`);
}

// Trailing "<name> <number>" (e.g. "Piplup 71") narrows to that exact
// printing instead of every card whose name contains "Piplup" — the
// trailing token only counts as a card number if it contains a digit, so
// a plain multi-word name search ("Mr Mime") still searches only by name.
const TRAILING_NUMBER = /^(.*\S)\s+(\S*\d\S*)$/;

export async function searchCards(query: string): Promise<PokemonCard[]> {
  const trimmed = query.trim();
  const keyword = keywordQuery(trimmed);
  if (keyword) {
    return get<PokemonCard[]>(`/cards?q=${encodeURIComponent(keyword)}&orderBy=-set.releaseDate&pageSize=50`);
  }
  const match = trimmed.match(TRAILING_NUMBER);

  const clauses = match
    ? [`name:"*${escapeQueryValue(match[1])}*"`, `number:"${escapeQueryValue(match[2])}"`]
    : [`name:"*${escapeQueryValue(trimmed)}*"`];

  return get<PokemonCard[]>(`/cards?q=${encodeURIComponent(clauses.join(" "))}&pageSize=50`);
}

function escapeQueryValue(value: string) {
  return value.replace(/"/g, '\\"');
}

// Batch-fetches specific cards by id — used to refresh stored prices for
// existing checklist rows (added before a price snapshot existed, or since
// gone stale) without requiring each one to be removed and re-added.
export async function getCardsByIds(ids: string[]): Promise<PokemonCard[]> {
  const unique = Array.from(new Set(ids));
  const chunkSize = 50;
  const all: PokemonCard[] = [];

  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const q = chunk.map((id) => `id:"${escapeQueryValue(id)}"`).join(" OR ");
    const json = await getRaw(`/cards?q=${encodeURIComponent(q)}&pageSize=${chunkSize}`);
    all.push(...(json.data as PokemonCard[]));
  }

  return all;
}

// What an auto-populate search means: a keyword such as "Tag Team", or else a
// card name — matched as whole words, not the wildcard substring searchCards()
// uses, so "Piplup" doesn't pull in unrelated cards.
function nameQuery(name: string) {
  return keywordQuery(name) ?? `name:"${escapeQueryValue(name)}"`;
}

// How many official cards a search would add, without fetching them all.
export async function countCardsByName(name: string): Promise<number> {
  const json = await getRaw(`/cards?q=${encodeURIComponent(nameQuery(name))}&pageSize=1&select=id`);
  return json.totalCount;
}

export async function countCardsByArtist(artist: string): Promise<number> {
  const q = `artist:"${escapeQueryValue(artist)}"`;
  const json = await getRaw(`/cards?q=${encodeURIComponent(q)}&pageSize=1&select=id`);
  return json.totalCount;
}

// Every official printing a name or keyword search matches (used by the paid
// auto-populate feature).
export async function findAllCardsByName(name: string): Promise<PokemonCard[]> {
  const pageSize = 250;
  const q = nameQuery(name);
  const all: PokemonCard[] = [];

  for (let page = 1; page <= 10; page++) {
    // Ordered by id so pages don't repeat or drop cards.
    const json = await getRaw(`/cards?q=${encodeURIComponent(q)}&orderBy=id&pageSize=${pageSize}&page=${page}`);
    const batch = json.data as PokemonCard[];
    all.push(...batch);
    if (batch.length < pageSize || all.length >= json.totalCount) break;
  }

  return all;
}

export const POKEMON_TYPES = [
  "Colorless",
  "Darkness",
  "Dragon",
  "Fairy",
  "Fighting",
  "Fire",
  "Grass",
  "Lightning",
  "Metal",
  "Psychic",
  "Water",
] as const;
export type PokemonType = (typeof POKEMON_TYPES)[number];

// Approximate, widely-recognized colors for each energy type — used purely
// as a UI color-code (chips, badges), not an official asset.
export const TYPE_COLORS: Record<PokemonType, string> = {
  Colorless: "#C7C6B9",
  Darkness: "#5B4A6F",
  Dragon: "#8B7FD6",
  Fairy: "#F0A6C8",
  Fighting: "#C77B3D",
  Fire: "#F0803C",
  Grass: "#4FC08D",
  Lightning: "#F2D94E",
  Metal: "#9FA8B5",
  Psychic: "#B15DC2",
  Water: "#4A90D9",
};

// Shared by the "bulk" auto-populate lookups (by type, by artist) — both can
// run to hundreds or low thousands of cards, so this caps higher (up to
// 5,000 cards / 20 pages) than findAllCardsByName, with headroom for future
// sets.
async function findAllCardsByField(field: string, value: string): Promise<PokemonCard[]> {
  const pageSize = 250;
  const q = `${field}:"${escapeQueryValue(value)}"`;
  const all: PokemonCard[] = [];

  for (let page = 1; page <= 20; page++) {
    const json = await getRaw(`/cards?q=${encodeURIComponent(q)}&pageSize=${pageSize}&page=${page}`);
    const batch = json.data as PokemonCard[];
    all.push(...batch);
    if (batch.length < pageSize || all.length >= json.totalCount) break;
  }

  return all;
}

// Every official printing of a given energy type.
export async function findAllCardsByType(type: string): Promise<PokemonCard[]> {
  return findAllCardsByField("types", type);
}

// Every official printing illustrated by a given artist.
export async function findAllCardsByArtist(artist: string): Promise<PokemonCard[]> {
  return findAllCardsByField("artist", artist);
}

// Used by spreadsheet import: looks up official cards by name, optionally
// narrowed by set name and/or card number (the same card name is often
// reprinted many times across sets, and even multiple times within one set
// as alt-art/secret-rare variants — number is the only reliable disambiguator).
export async function findCardCandidates(params: {
  name: string;
  setName?: string;
  number?: string;
}): Promise<PokemonCard[]> {
  const clauses = [`name:"${escapeQueryValue(params.name)}"`];
  if (params.setName) clauses.push(`set.name:"${escapeQueryValue(params.setName)}"`);
  if (params.number) clauses.push(`number:"${escapeQueryValue(params.number)}"`);
  return get<PokemonCard[]>(`/cards?q=${encodeURIComponent(clauses.join(" "))}&pageSize=10`);
}

// tcgplayer.prices keys look like: normal, holofoil, reverseHolofoil,
// "1stEditionHolofoil", "1stEditionNormal", unlimitedHolofoil, etc.
const VARIATION_LABELS: Record<string, string> = {
  normal: "Normal",
  holofoil: "Holofoil",
  reverseHolofoil: "Reverse Holo",
  "1stEditionNormal": "1st Edition",
  "1stEditionHolofoil": "1st Edition Holofoil",
  unlimitedHolofoil: "Unlimited Holofoil",
  unlimited: "Unlimited",
};

export function cardVariations(card: PokemonCard) {
  const prices = card.tcgplayer?.prices;
  if (!prices || Object.keys(prices).length === 0) {
    return [{ key: "normal", label: "Normal", marketPrice: null as number | null }];
  }
  return Object.entries(prices).map(([key, p]) => ({
    key,
    label: VARIATION_LABELS[key] ?? key,
    marketPrice: p.market ?? p.mid ?? null,
  }));
}
