import { NextRequest, NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@/lib/admin";
import { getMarketCard, getMarketSealed, listSetCards, listSetSealed } from "@/lib/catalog";
import { MarketError, getGradedPrices } from "@/lib/marketData";
import { createClient } from "@/lib/supabase/server";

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
      // The signed-in user's own checklist (RLS keeps it to theirs), one
      // entry per card: the price view already covers its printings.
      case "masterCards": {
        if (!param("id")) return missing();
        const byCard = new Map<string, { id: string; name: string; number: string; setName: string }>();
        // Paged: a type or artist set can exceed the 1,000-row response cap.
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase
            .from("master_set_cards")
            .select("external_card_id, card_name, card_number, set_name")
            .eq("master_set_id", param("id"))
            .order("id")
            .range(from, from + 999);
          if (error) throw new Error(error.message);
          for (const r of data) {
            byCard.set(r.external_card_id, {
              id: r.external_card_id,
              name: r.card_name,
              number: r.card_number ?? "",
              setName: r.set_name ?? "",
            });
          }
          if (data.length < 1000) break;
        }
        return NextResponse.json({ cards: [...byCard.values()] });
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
