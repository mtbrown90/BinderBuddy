// PokemonPriceTracker lookups for the Market page. Server-side only.
//
// Every call spends credits from a small daily budget (shared with the graded
// price lookup in pokemonPriceTracker.ts), and list calls are billed by
// `limit`, so requests are kept narrow and cached for everyone.
const BASE_URL = "https://www.pokemonpricetracker.com/api/v2";
const HOUR = 60 * 60;
// Asks for 6 months; the plan clips it to whatever it allows.
const HISTORY_DAYS = 180;

export type PricePoint = { date: string; price: number };
export type RawPrice = { printing: string; condition: string; price: number };
export type GradedPrice = {
  company: string;
  grade: number;
  price: number;
  sales: number;
  lastSale: string | null;
};
export type CardPrinting = { tcgPlayerId: string; name: string; cardNumber: string };
export type CardMarket = {
  name: string;
  setName: string;
  cardNumber: string;
  imageUrl: string | null;
  market: number | null;
  raw: RawPrice[];
  graded: GradedPrice[];
  history: PricePoint[];
};
export type SealedProduct = { tcgPlayerId: string; name: string; price: number | null; imageUrl: string | null };
export type SealedMarket = SealedProduct & { setName: string; history: PricePoint[] };

export class MarketError extends Error {}

type ApiSealed = {
  tcgPlayerId: string;
  name: string;
  setName: string;
  unopenedPrice?: number;
  imageCdnUrl400?: string;
  priceHistory?: { date: string; unopenedPrice?: number }[];
};

type ApiCard = {
  tcgPlayerId: string;
  name: string;
  setName: string;
  cardNumber?: string;
  imageCdnUrl400?: string;
  prices?: { market?: number; variants?: Record<string, Record<string, { price?: number }>> };
  priceHistory?: { conditions?: Record<string, { history?: { date: string; market?: number }[] }> };
  ebay?: {
    salesByGrade?: Record<
      string,
      { count?: number; medianPrice?: number; lastSaleDate?: string; smartMarketPrice?: { price?: number } }
    >;
  };
};

async function call<T>(path: string, params: Record<string, string>, revalidate: number) {
  const key = process.env.POKEMON_PRICE_TRACKER_API_KEY;
  if (!key) throw new MarketError("Price lookups aren't configured.");

  const res = await fetch(`${BASE_URL}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${key}` },
    next: { revalidate },
  });
  if (res.status === 429) {
    throw new MarketError("The daily price lookup limit has been reached. It resets at midnight UTC.");
  }
  if (!res.ok) throw new MarketError("The price service isn't responding right now. Try again in a moment.");

  const json = (await res.json()) as { data?: T | T[]; metadata?: { hasMore?: boolean } };
  const data = Array.isArray(json.data) ? json.data : json.data ? [json.data] : [];
  return { data, hasMore: json.metadata?.hasMore === true };
}

// This service prefixes most set names ("ME: Ascended Heroes"), so the
// dropdown's pokemontcg.io name has to be translated before filtering by it.
async function resolveSetName(setName: string): Promise<string> {
  const { data } = await call<{ name: string }>("/sets", { search: setName, limit: "10" }, 7 * 24 * HOUR);
  const target = setName.toLowerCase();
  const match = data.find((s) => {
    const full = s.name.toLowerCase();
    const unprefixed = full.replace(/^[a-z0-9&]+:\s*/, "");
    return [full, unprefixed].some((n) => n === target || n === `${target} set`);
  });
  return match?.name ?? setName;
}

// "075/131" and "75" are the same card.
function sameNumber(a: string | undefined, b: string) {
  const norm = (s: string) => s.split("/")[0].trim().toLowerCase().replace(/^0+(?=\d)/, "");
  return a != null && norm(a) === norm(b);
}

// One card number can be several products (regular, Poke Ball pattern, ...).
export async function findCardPrintings(setName: string, name: string, number: string): Promise<CardPrinting[]> {
  const set = await resolveSetName(setName);
  const { data } = await call<ApiCard>("/cards", { set, search: `${name} ${number}`, limit: "3" }, 24 * HOUR);
  return data
    .filter((c) => sameNumber(c.cardNumber, number))
    .map((c) => ({ tcgPlayerId: c.tcgPlayerId, name: c.name, cardNumber: c.cardNumber ?? number }));
}

export async function getCardMarket(tcgPlayerId: string): Promise<CardMarket | null> {
  const { data } = await call<ApiCard>(
    "/cards",
    { tcgPlayerId, includeEbay: "true", includeHistory: "true", days: String(HISTORY_DAYS) },
    12 * HOUR
  );
  const card = data[0];
  if (!card) return null;

  const raw = Object.entries(card.prices?.variants ?? {}).flatMap(([printing, conditions]) =>
    Object.entries(conditions).flatMap(([condition, v]) =>
      v.price != null ? [{ printing, condition, price: v.price }] : []
    )
  );

  // Keys look like psa10, bgs9_5, cgc8.
  const graded = Object.entries(card.ebay?.salesByGrade ?? {})
    .flatMap(([key, g]) => {
      const m = key.match(/^([a-z]+)(\d+(?:_\d)?)$/);
      const price = g.smartMarketPrice?.price ?? g.medianPrice;
      if (!m || price == null) return [];
      return [
        {
          company: m[1].toUpperCase(),
          grade: Number(m[2].replace("_", ".")),
          price,
          sales: g.count ?? 0,
          lastSale: g.lastSaleDate ?? null,
        },
      ];
    })
    .sort((a, b) => b.grade - a.grade || a.company.localeCompare(b.company));

  const byCondition = card.priceHistory?.conditions ?? {};
  const series = byCondition["Near Mint"] ?? Object.values(byCondition)[0];

  return {
    name: card.name,
    setName: card.setName,
    cardNumber: card.cardNumber ?? "",
    imageUrl: card.imageCdnUrl400 ?? null,
    market: card.prices?.market ?? null,
    raw,
    graded,
    history: (series?.history ?? []).flatMap((p) => (p.market != null ? [{ date: p.date, price: p.market }] : [])),
  };
}

function toSealed(p: ApiSealed): SealedProduct {
  return {
    tcgPlayerId: p.tcgPlayerId,
    name: p.name,
    price: p.unopenedPrice ?? null,
    imageUrl: p.imageCdnUrl400 ?? null,
  };
}

export async function listSealed(setName: string): Promise<SealedProduct[]> {
  const set = await resolveSetName(setName);
  const all: ApiSealed[] = [];
  const pageSize = 20;
  for (let page = 0; page < 5; page++) {
    const { data, hasMore } = await call<ApiSealed>(
      "/sealed-products",
      { set, limit: String(pageSize), offset: String(page * pageSize) },
      24 * HOUR
    );
    all.push(...data);
    if (!hasMore) break;
  }
  return all.map(toSealed).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getSealedMarket(tcgPlayerId: string): Promise<SealedMarket | null> {
  const { data } = await call<ApiSealed>(
    "/sealed-products",
    { tcgPlayerId, includeHistory: "true", days: String(HISTORY_DAYS) },
    12 * HOUR
  );
  const product = data[0];
  if (!product) return null;
  return {
    ...toSealed(product),
    setName: product.setName,
    history: (product.priceHistory ?? []).flatMap((p) =>
      p.unopenedPrice != null ? [{ date: p.date, price: p.unopenedPrice }] : []
    ),
  };
}
