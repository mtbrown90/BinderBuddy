import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { Binder } from "@/lib/binders";
import { getMasterSetLimitInfo } from "@/lib/masterSetLimit";
import BinderEditor from "./BinderEditor";

export default async function BinderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: binder }, { data: masterSets }, { data: owned }, { unlimited }] = await Promise.all([
    supabase.from("binders").select("id, name, pockets, pages, slots").eq("id", id).maybeSingle(),
    supabase.from("master_sets").select("id, name").order("name"),
    supabase.from("collection_entries").select("external_card_id").eq("user_id", user.id).eq("status", "owned"),
    getMasterSetLimitInfo(supabase, user.id),
  ]);
  if (!binder) notFound();

  return (
    <div>
      <Link href="/binders" className="flex items-center gap-1 text-sm text-muted mb-3">
        <ChevronLeft size={15} /> All binders
      </Link>
      <h1 className="font-semibold text-lg mb-3">{binder.name}</h1>
      <BinderEditor
        binder={binder as Binder}
        masterSets={masterSets ?? []}
        ownedIds={(owned ?? []).map((e) => e.external_card_id)}
        canPrint={unlimited}
      />
    </div>
  );
}
