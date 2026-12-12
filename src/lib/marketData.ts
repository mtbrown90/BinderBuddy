// Graded prices for the Market page, from PokemonPriceTracker. Server-side
// only. Raw prices and history come from our own catalog (catalog.ts).
//
// Every call spends credits from a small daily budget (shared with the graded
// price lookup in pokemonPriceTracker.ts), and list calls are billed by
// `limit`, so requests are kept narrow, cached, and only made on request.
const BASE_URL = "https://www.pokemonpricetracker.com/api/v2";
const HOUR = 60 * 60;

export type GradedPrice = {
  company: string;
  grade: number;
  price: number;
  sales: number;
  lastSale: string | null;
};

export class MarketError extends Error {}

type ApiCard = {
  tcgPlayerId: string;
  cardNumber?: string;
  ebay?: {
    salesByGrade?: Record<
      string,
      { count?: number; medianPrice?: number; lastSaleDate?: string; smartMarketPrice?: { price?: number } }
    >;
  };
};

async function call<T>(path: string, params: Record<string, string>, revalidate: number) {
  const key = process.env.POKEMON_PRICE_TRACKER_API_KEY;
  if (!key) throw new MarketError("Graded price lookups aren't configured.");

  const res = await fetch(`${BASE_URL}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${key}` },
    next: { revalidate },
  });
  if (res.status === 429) {
    throw new MarketError("The daily graded lookup limit has been reached. It resets at midnight UTC.");
  }
  if (!res.ok) throw new MarketError("The graded price service isn't responding right now. Try again in a moment.");

  const json = (await res.json()) as { data?: T | T[] };
  return Array.isArray(json.data) ? json.data : json.data ? [json.data] : [];
}

// This service prefixes most set names ("ME: Ascended Heroes").
async function resolveSetName(setName: string): Promise<string> {
  const data = await call<{ name: string }>("/sets", { search: setName, limit: "10" }, 7 * 24 * HOUR);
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

export async function getGradedPrices(setName: string, name: string, number: string): Promise<GradedPrice[]> {
  const set = await resolveSetName(setName);
  const matches = await call<ApiCard>("/cards", { set, search: `${name} ${number}`, limit: "3" }, 24 * HOUR);
  const found = matches.find((c) => sameNumber(c.cardNumber, number));
  if (!found) return [];

  const [card] = await call<ApiCard>(
    "/cards",
    { tcgPlayerId: found.tcgPlayerId, includeEbay: "true" },
    12 * HOUR
  );

  // Keys look like psa10, bgs9_5, cgc8.
  return Object.entries(card?.ebay?.salesByGrade ?? {})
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
}
