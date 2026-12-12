import { NextRequest, NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@/lib/admin";
import { getMarketCard, getMarketSealed, getSetValue, listSetCards, listSetSealed } from "@/lib/catalog";
import { MarketError, getGradedPrices } from "@/lib/marketData";
import { createClient } from "@/lib/supabase/server";

// The signed-in user's master set checklist (RLS keeps it to theirs), each
// printing marked owned or not. Both reads are paged: a type or artist set,
// or a big collection, can pass the 1,000-row response cap.
async function masterRows(supabase: Awaited<ReturnType<typeof createClient>>, masterSetId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const owned = new Set<string>();
  for (let from = 0; ; from += 1000) {
    // The user filter matters: other people's for-trade cards are readable.
    const { data, error } = await supabase
      .from("collection_entries")
      .select("external_card_id, variation_type")
      .eq("user_id", user?.id ?? "")
      .eq("status", "owned")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const e of data) owned.add(`${e.external_card_id}::${e.variation_type.toLowerCase()}`);
    if (data.length < 1000) break;
  }

  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("master_set_cards")
      .select("external_card_id, card_name, card_number, set_name, variation_type")
      .eq("master_set_id", masterSetId)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(
      ...data.map((c) => ({ ...c, owned: owned.has(`${c.external_card_id}::${c.variation_type.toLowerCase()}`) }))
    );
    if (data.length < 1000) return rows;
  }
}

// Admin-only while the Market page is a preview: the graded prices need the
// provider's commercial plan to show to paying users, and TCGCSV (raw and
// sealed) hasn't been asked about this use yet.
export async function GET(req: NextRequest) {
  if (!(await isCurrentUserAdmin())) {
    return NextResponse.json({ error: "Admins only" }, { status: 403 });
  }

  const param = (k: string) => req.nextUrl.searchParams.get(k)?.trim() ?? "";
  const missing = () => NextResponse.json({ error: "Missing parameters" }, { status: 400 });

  try {
    const supabase = await createClient();
    switch (param("action")) {
      case "cards": {
        if (!param("setId")) return missing();
        return NextResponse.json({ cards: await listSetCards(supabase, param("setId")) });
      }
      // A master set's cards, one entry per card: the price view already
      // covers its printings.
      case "masterCards": {
        if (!param("id")) return missing();
        const byCard = new Map<
          string,
          { id: string; name: string; number: string; setName: string; hasOwned: boolean; hasMissing: boolean }
        >();
        for (const row of await masterRows(supabase, param("id"))) {
          const card = byCard.get(row.external_card_id) ?? {
            id: row.external_card_id,
            name: row.card_name,
            number: row.card_number ?? "",
            setName: row.set_name ?? "",
            hasOwned: false,
            hasMissing: false,
          };
          if (row.owned) card.hasOwned = true;
          else card.hasMissing = true;
          byCard.set(row.external_card_id, card);
        }
        return NextResponse.json({ cards: [...byCard.values()] });
      }
      // The whole master set as one item: what it's worth, and its chart.
      case "masterValue": {
        if (!param("id")) return missing();
        const rows = await masterRows(supabase, param("id"));
        const show = param("show");
        const picked = rows.filter((row) => (show === "owned" ? row.owned : show === "unowned" ? !row.owned : true));
        const value = await getSetValue(
          supabase,
          picked.map((row) => ({ cardId: row.external_card_id, variation: row.variation_type }))
        );
        return NextResponse.json({ value });
      }
      case "card": {
        if (!param("id")) return missing();
        return NextResponse.json({ card: await getMarketCard(supabase, param("id")) });
      }
      // Separate from "card" because it's the one thing with a daily limit.
      case "graded": {
        if (!param("id")) return missing();
        const card = await getMarketCard(supabase, param("id"));
        if (!card) return NextResponse.json({ graded: [] });
        const baseName = card.name.replace(/\s*\([^)]*\)/g, "");
        return NextResponse.json({ graded: await getGradedPrices(card.setName, baseName, card.number) });
      }
      case "sealedList": {
        if (!param("setId")) return missing();
        return NextResponse.json({ products: await listSetSealed(supabase, param("setId")) });
      }
      case "sealed": {
        if (!param("id")) return missing();
        return NextResponse.json({ product: await getMarketSealed(supabase, Number(param("id"))) });
      }
      default:
        return missing();
    }
  } catch (err) {
    const message = err instanceof MarketError ? err.message : "Couldn't load that right now. Try again in a moment.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
