import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BINDER_LAYOUTS, type BinderSlots, type Pockets } from "@/lib/binders";
import BinderPagePreview from "@/components/BinderPagePreview";
import DesignActions from "./DesignActions";

export default async function DesignsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pockets?: string }>;
}) {
  const { q = "", pockets = "" } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // RLS returns approved designs plus the user's own, whatever their status.
  let query = supabase
    .from("binder_designs")
    .select("id, user_id, title, description, pockets, slots, status")
    .order("created_at", { ascending: false })
    .limit(48);
  if (q.trim()) query = query.ilike("search_text", `%${q.trim().toLowerCase().replace(/[\\%_]/g, "\\$&")}%`);
  if (Number(pockets) in BINDER_LAYOUTS) query = query.eq("pockets", Number(pockets));
  const [{ data: designs, error }, { data: binders }] = await Promise.all([
    query,
    supabase.from("binders").select("id, name, pockets").order("created_at"),
  ]);
  const input = "bg-panel-2 border border-border rounded-lg px-3 py-2 text-sm text-ink";

  return (
    <div>
      <Link href="/binders" className="flex items-center gap-1 text-sm text-muted mb-3">
        <ChevronLeft size={15} /> All binders
      </Link>
      <h1 className="font-semibold text-lg mb-3">Shared page designs</h1>
      <form className="flex flex-wrap gap-2 mb-4">
        <input name="q" defaultValue={q} placeholder="Search by Pokémon or theme…" className={`${input} flex-1 min-w-40`} />
        <select name="pockets" defaultValue={pockets} className={input}>
          <option value="">Any size</option>
          {Object.keys(BINDER_LAYOUTS).map((p) => (
            <option key={p} value={p}>
              {p} pockets
            </option>
          ))}
        </select>
        <button type="submit" className="bg-panel-2 border border-border rounded-lg px-4 py-2 text-sm font-semibold">
          Search
        </button>
      </form>

      {error ? (
        <p className="text-sm text-bad">Couldn&apos;t load designs. Reload to try again.</p>
      ) : !designs?.length ? (
        <p className="text-sm text-muted">
          {q || pockets ? "No designs match." : "No shared designs yet. Share a page from one of your binders."}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {designs.map((d) => (
            <div key={d.id} className="flex flex-col gap-2 bg-panel border border-border rounded-2xl p-3">
              <div>
                <div className="font-semibold text-sm">{d.title}</div>
                {d.description && <div className="text-xs text-muted">{d.description}</div>}
                {d.status !== "public" && (
                  <div className="text-xs text-amber">
                    {d.status === "review" ? "Waiting for review" : "Not approved"}
                  </div>
                )}
              </div>
              <BinderPagePreview pockets={d.pockets as Pockets} slots={d.slots as BinderSlots} />
              <DesignActions
                id={d.id}
                mine={d.user_id === user.id}
                binders={(binders ?? []).filter((b) => b.pockets === d.pockets)}
                pockets={d.pockets}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
