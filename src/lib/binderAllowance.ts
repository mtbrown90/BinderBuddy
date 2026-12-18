import type { SupabaseClient } from "@supabase/supabase-js";
import { getMasterSetLimitInfo } from "@/lib/masterSetLimit";

// One free binder, plus one for each paid master set. Subscribers, admins
// and lifetime-free accounts (see getMasterSetLimitInfo) have no limit.
export async function getBinderAllowance(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  userId: string
) {
  const [{ unlimited }, { count: purchases }, { count: used }] = await Promise.all([
    getMasterSetLimitInfo(supabase, userId),
    supabase
      .from("masterset_purchases")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "completed")
      // Free member fills don't count, or they would leave extra binders
      // behind after a membership ends.
      .gt("amount_cents", 0),
    supabase.from("binders").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  const allowed = 1 + (purchases ?? 0);
  return { unlimited, allowed, used: used ?? 0, canCreate: unlimited || (used ?? 0) < allowed };
}
