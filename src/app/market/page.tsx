import { redirect } from "next/navigation";
import { TrendingUp } from "lucide-react";
import { isCurrentUserAdmin } from "@/lib/admin";
import { listSets } from "@/lib/pokemontcg";
import { createClient } from "@/lib/supabase/server";
import MarketBrowser from "./MarketBrowser";

export default async function MarketPage() {
  if (!(await isCurrentUserAdmin())) redirect("/");

  const supabase = await createClient();
  const [sets, { data: masterSets }] = await Promise.all([
    listSets().catch(() => []),
    supabase.from("master_sets").select("id, name").order("name"),
  ]);

  return (
    <div>
      <h1 className="font-semibold text-lg flex items-center gap-2 mb-1">
        <TrendingUp size={18} className="text-amber" /> Market
      </h1>
      <p className="text-sm text-muted mb-5">Raw, graded and sealed prices. Admin preview.</p>
      {sets.length === 0 && (
        <p className="text-sm text-bad mb-3">Couldn&apos;t load the official sets right now. Reload to try again.</p>
      )}
      <MarketBrowser sets={sets.map((s) => ({ id: s.id, name: s.name }))} masterSets={masterSets ?? []} />
    </div>
  );
}
