// Reads from our own card catalog and price history (filled by
// scripts/sync-catalog.mjs). Pass the signed-in user's client: the tables
// are readable by anyone signed in.
import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any, any, any>;

export type PricePoint = { date: string; price: number };
export type PriceSeries = { label: string; points: PricePoint[] };
export type CatalogSetOption = { id: string; name: string; isExtra: boolean };
export type CatalogCardOption = { id: string; name: string; number: string; isVariant: boolean };
export type MarketCard = {
  name: string;
  setName: string;
  number: string;
  imageUrl: string | null;
  series: PriceSeries[];
  // The same card number's other listings (pattern, stamp and holo copies).
  others: { id: string; name: string }[];
};
export type SealedProduct = { id: number; name: string; price: number | null; imageUrl: string | null };
export type MarketSealed = SealedProduct & { setName: string; series: PriceSeries[] };

// Sets are capped at 1,000 rows a response, and some promo groups are bigger.
const PAGE = 1000;

export async function listCatalogSets(db: Client): Promise<CatalogSetOption[]> {
  const { data, error } = await db
    .from("catalog_sets")
    .select("id, name, series")
    .order("release_date", { ascending: false, nullsFirst: false })
    .limit(PAGE);
  if (error) throw new Error(error.message);
  return data.map((s) => ({ id: s.id, name: s.name, isExtra: s.series === "Promos & extras" }));
}

export async function listSetCards(db: Client, setId: string): Promise<CatalogCardOption[]> {
  const cards: CatalogCardOption[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("catalog_cards")
      .select("id, name, number, is_variant")
      .eq("set_id", setId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    cards.push(...data.map((c) => ({ id: c.id, name: c.name, number: c.number ?? "", isVariant: c.is_variant })));
    if (data.length < PAGE) return cards;
  }
}

async function priceSeries(db: Client, productId: number | null): Promise<PriceSeries[]> {
  if (productId == null) return [];
  const { data, error } = await db.from("price_history").select("label, days, prices").eq("product_id", productId);
  if (error) throw new Error(error.message);
  return data
    .map((s) => ({
      label: s.label as string,
      points: (s.days as string[]).map((date, i) => ({ date, price: (s.prices as number[])[i] })),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export async function getMarketCard(db: Client, cardId: string): Promise<MarketCard | null> {
  const { data: card, error } = await db
    .from("catalog_cards")
    .select("set_id, name, number, image_large, image_small, tcgplayer_id, variations, catalog_sets(name)")
    .eq("id", cardId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!card) return null;

  const { data: others } = await db
    .from("catalog_cards")
    .select("id, name")
    .eq("set_id", card.set_id)
    .eq("number", card.number)
    .order("is_variant")
    .order("name");

  // Put the card's main printing first, so it drives the headline price.
  const main = (card.variations as { label: string }[])[0]?.label;
  const series = (await priceSeries(db, card.tcgplayer_id)).sort(
    (a, b) => Number(b.label === main) - Number(a.label === main)
  );

  return {
    name: card.name,
    setName: (card.catalog_sets as unknown as { name: string } | null)?.name ?? "",
    number: card.number ?? "",
    imageUrl: card.image_large ?? card.image_small,
    series,
    others: (others ?? []).length > 1 ? (others ?? []) : [],
  };
}

export async function listSetSealed(db: Client, setId: string): Promise<SealedProduct[]> {
  const { data, error } = await db
    .from("catalog_sealed")
    .select("product_id, name, image, market_price")
    .eq("set_id", setId)
    .order("name")
    .limit(PAGE);
  if (error) throw new Error(error.message);
  return data.map((p) => ({ id: p.product_id, name: p.name, price: p.market_price, imageUrl: p.image }));
}

export async function getMarketSealed(db: Client, productId: number): Promise<MarketSealed | null> {
  const { data: p, error } = await db
    .from("catalog_sealed")
    .select("product_id, name, image, market_price, catalog_sets(name)")
    .eq("product_id", productId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!p) return null;
  return {
    id: p.product_id,
    name: p.name,
    price: p.market_price,
    imageUrl: p.image,
    setName: (p.catalog_sets as unknown as { name: string } | null)?.name ?? "",
    series: await priceSeries(db, productId),
  };
}

export type SetValue = {
  // Checklist printings asked about, and how many of them have prices.
  printings: number;
  priced: number;
  total: number;
  history: PricePoint[];
};

// What one of each listed printing is worth, now and over time.
export async function getSetValue(db: Client, printings: { cardId: string; variation: string }[]): Promise<SetValue> {
  // In chunks: the ids travel in the request URL.
  const chunks = <T>(list: T[], size: number) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

  const productFor = new Map<string, number>();
  await Promise.all(
    chunks([...new Set(printings.map((p) => p.cardId))], 200).map(async (ids) => {
      const { data, error } = await db.from("catalog_cards").select("id, tcgplayer_id").in("id", ids);
      if (error) throw new Error(error.message);
      for (const c of data) if (c.tcgplayer_id != null) productFor.set(c.id, c.tcgplayer_id);
    })
  );

  const seriesFor = new Map<number, { label: string; days: string[]; prices: number[] }[]>();
  await Promise.all(
    chunks([...new Set(productFor.values())], 100).map(async (ids) => {
      const { data, error } = await db
        .from("price_history")
        .select("product_id, label, days, prices")
        .in("product_id", ids);
      if (error) throw new Error(error.message);
      for (const s of data) seriesFor.set(s.product_id, [...(seriesFor.get(s.product_id) ?? []), s]);
    })
  );

  const matched = printings.flatMap((p) => {
    const series = seriesFor.get(productFor.get(p.cardId) ?? -1) ?? [];
    // Older saves may name a print differently; a lone series is unambiguous.
    const found =
      series.find((s) => s.label.toLowerCase() === p.variation.toLowerCase()) ??
      (series.length === 1 ? series[0] : undefined);
    return found ? [found] : [];
  });

  const dates = [...new Set(matched.flatMap((s) => s.days))].sort();
  const sums = new Array<number>(dates.length).fill(0);
  for (const s of matched) {
    // Carry the last known price forward. Before a card's first price (it
    // hadn't been released) use that first price, so a new release doesn't
    // show up as the whole set gaining value.
    let next = 0;
    let price = s.prices[0];
    dates.forEach((date, i) => {
      while (next < s.days.length && s.days[next] <= date) price = s.prices[next++];
      sums[i] += price;
    });
  }

  const history = dates.map((date, i) => ({ date, price: Math.round(sums[i] * 100) / 100 }));
  return {
    printings: printings.length,
    priced: matched.length,
    total: history[history.length - 1]?.price ?? 0,
    history,
  };
}
