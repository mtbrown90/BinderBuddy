import type { SupabaseClient } from "@supabase/supabase-js";
import type { PokemonCard } from "@/lib/pokemontcg";

// pokemontcg.io has no prices for the newest sets (30th Celebration among
// them), so borrow them from our own catalog. Only cards with no price data
// at all are touched. Those already show as a single "Normal" printing, and
// keep that label so what people own still matches.
export async function withCatalogPrices(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: SupabaseClient<any, any, any>,
  cards: PokemonCard[]
): Promise<PokemonCard[]> {
  const unpriced = cards.filter((c) => Object.keys(c.tcgplayer?.prices ?? {}).length === 0).map((c) => c.id);
  if (unpriced.length === 0) return cards;

  const prices = new Map<string, number>();
  // In chunks: the ids travel in the request URL.
  for (let i = 0; i < unpriced.length; i += 200) {
    const { data } = await client
      .from("catalog_cards")
      .select("id, variations")
      .in("id", unpriced.slice(i, i + 200));
    for (const row of data ?? []) {
      // The main printing is listed first.
      const price = (row.variations as { marketPrice: number | null }[]).find((v) => v.marketPrice != null);
      if (price?.marketPrice != null) prices.set(row.id, price.marketPrice);
    }
  }

  return cards.map((c) => {
    const market = prices.get(c.id);
    return market == null ? c : { ...c, tcgplayer: { ...c.tcgplayer, prices: { normal: { market } } } };
  });
}
