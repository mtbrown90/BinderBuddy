import type { SupabaseClient } from "@supabase/supabase-js";
import { isCurrentUserAdmin } from "@/lib/admin";
import { activeTrialEnd } from "@/lib/trial";

// Statuses that count as "unlimited access" — everything else (past_due,
// canceled, unpaid, incomplete_expired, ...) falls back to the free-tier
// limit. A lapsed past_due subscription that later recovers flips back to
// "active" automatically via the webhook, so no grace-period logic here.
const UNLIMITED_STATUSES = new Set(["active", "trialing"]);

// A member pays for nothing else in the app: an active subscription (including
// one whose first months are free from a code), an admin's 3-month grant,
// lifetime free, or an admin.
async function getMembership(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>
) {
  // profiles' column-level grant deliberately excludes subscription/billing
  // columns (see get_own_subscription_info() in schema.sql) — a plain
  // .select() for them fails silently for the caller's own client, so this
  // goes through the security-definer RPC instead. It always reflects the
  // signed-in session (auth.uid()).
  const [{ data: profileRows }, { data: auth }, isAdmin] = await Promise.all([
    supabase.rpc("get_own_subscription_info"),
    supabase.auth.getUser(),
    isCurrentUserAdmin(),
  ]);
  const profile = profileRows?.[0];
  const paying = UNLIMITED_STATUSES.has(profile?.subscription_status ?? "");
  const lifetime = isAdmin || profile?.lifetime_free === true;
  const trialEnd = activeTrialEnd(auth.user?.app_metadata);
  return {
    member: paying || lifetime || trialEnd !== null,
    // Only set when the grant is the sole reason they're a member.
    freeUntil: paying || lifetime ? null : trialEnd,
    hasBillingHistory: Boolean(profile?.stripe_customer_id),
  };
}

// For the signed-in user. The Store's checkout routes use this to decide
// whether to charge at all.
export async function isCurrentUserMember(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>
): Promise<boolean> {
  return (await getMembership(supabase)).member;
}

export type MasterSetLimitInfo = {
  ownedCount: number;
  unlimited: boolean;
  // The free simple-create form is only for the first master set — beyond
  // that (unless subscribed), a new one always goes through the existing
  // paid auto-populate purchase in Store, which has no cap of its own
  // ("buy as many as you want").
  canCreateFree: boolean;
  // Has a Stripe customer on file, even if the subscription has since
  // lapsed — used to still show a "Manage subscription" link.
  hasBillingHistory: boolean;
  // End of an admin's 3-month grant, when that's what makes them unlimited.
  freeUntil?: string | null;
};

export async function getMasterSetLimitInfo(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  userId: string
): Promise<MasterSetLimitInfo> {
  // Every caller passes the signed-in user's own id.
  const [{ count: ownedCount }, { member, freeUntil, hasBillingHistory }] = await Promise.all([
    supabase.from("master_sets").select("id", { count: "exact", head: true }).eq("user_id", userId),
    getMembership(supabase),
  ]);
  const owned = ownedCount ?? 0;

  return {
    ownedCount: owned,
    unlimited: member,
    canCreateFree: member || owned < 1,
    hasBillingHistory,
    freeUntil,
  };
}
