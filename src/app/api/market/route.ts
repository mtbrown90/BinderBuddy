import { NextRequest, NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@/lib/admin";
import { listCardsInSet } from "@/lib/pokemontcg";
import { createClient } from "@/lib/supabase/server";
import {
  MarketError,
  findCardPrintings,
  getCardMarket,
  getSealedMarket,
  listSealed,
} from "@/lib/marketData";

// Admin-only while the Market page is a preview: showing this price data in
// an app that takes payments needs the provider's commercial plan.
export async function GET(req: NextRequest) {
  if (!(await isCurrentUserAdmin())) {
    return NextResponse.json({ error: "Admins only" }, { status: 403 });
  }

  const param = (k: string) => req.nextUrl.searchParams.get(k)?.trim() ?? "";
  const missing = () => NextResponse.json({ error: "Missing parameters" }, { status: 400 });

  try {
    switch (param("action")) {
      // The card dropdown comes from pokemontcg.io, which costs no credits.
      case "cards": {
        if (!param("setId")) return missing();
        const cards = await listCardsInSet(param("setId"));
        return NextResponse.json({
          cards: cards.map((c) => ({ id: c.id, name: c.name, number: c.number })),
        });
      }
      // The signed-in user's own checklist (RLS keeps it to theirs), one
      // entry per card: the price view already covers its printings.
      case "masterCards": {
        if (!param("id")) return missing();
        const supabase = await createClient();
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
      case "printings": {
        if (!param("set") || !param("name") || !param("number")) return missing();
        return NextResponse.json({
          printings: await findCardPrintings(param("set"), param("name"), param("number")),
        });
      }
      case "card": {
        if (!param("id")) return missing();
        return NextResponse.json({ card: await getCardMarket(param("id")) });
      }
      case "sealedList": {
        if (!param("set")) return missing();
        return NextResponse.json({ products: await listSealed(param("set")) });
      }
      case "sealed": {
        if (!param("id")) return missing();
        return NextResponse.json({ product: await getSealedMarket(param("id")) });
      }
      default:
        return missing();
    }
  } catch (err) {
    const message = err instanceof MarketError ? err.message : "Couldn't load that right now. Try again in a moment.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
