import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { BinderCard } from "@/lib/binders";

const LIMIT = 60;

// Cards to drop into a binder: the whole catalog (by name, optionally with a
// card number), the user's own collection, or one of their master sets.
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const source = req.nextUrl.searchParams.get("source") ?? "search";
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const fail = () => NextResponse.json({ error: "Couldn't load cards. Try again in a moment." }, { status: 502 });

  if (source === "search") {
    if (q.length < 2) return NextResponse.json({ cards: [] });
    // "piplup 71" means that name and that card number.
    const [, namePart, number] = q.match(/^(.*\S)\s+#?(\S*\d\S*)$/) ?? [null, q, null];
    let query = supabase
      .from("catalog_cards")
      .select("id, name, number, image_small, catalog_sets(name, release_date)")
      .ilike("name", `%${namePart.replace(/[\\%_]/g, "\\$&")}%`)
      .order("name")
      .order("id")
      .limit(LIMIT);
    if (number) query = query.eq("number", number.replace(/^0+(?=\d)/, ""));
    const { data, error } = await query;
    if (error) return fail();
    const cards: BinderCard[] = data.map((c) => ({
      id: c.id,
      name: c.name,
      set: `${(c.catalog_sets as unknown as { name: string } | null)?.name ?? ""} #${c.number ?? ""}`,
      image: c.image_small,
    }));
    return NextResponse.json({ cards });
  }

  const rows: { external_card_id: string; card_name: string; set_name: string | null; image_url: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    // collection_entries also exposes other people's for-trade cards, hence
    // the explicit user filter. master_set_cards is owner-only.
    const base =
      source === "collection"
        ? supabase.from("collection_entries").select("external_card_id, card_name, set_name, image_url").eq("user_id", user.id).eq("status", "owned")
        : supabase.from("master_set_cards").select("external_card_id, card_name, set_name, image_url").eq("master_set_id", source);
    const { data, error } = await base.order("id").range(from, from + 999);
    if (error) return fail();
    rows.push(...data);
    if (data.length < 1000) break;
  }

  const byId = new Map<string, BinderCard>();
  for (const r of rows) {
    byId.set(r.external_card_id, {
      id: r.external_card_id,
      name: r.card_name,
      set: r.set_name ?? "",
      image: r.image_url,
    });
  }
  const needle = q.toLowerCase();
  const cards = [...byId.values()]
    .filter((c) => !needle || `${c.name} ${c.set}`.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name) || a.set.localeCompare(b.set))
    .slice(0, 300);
  return NextResponse.json({ cards });
}
