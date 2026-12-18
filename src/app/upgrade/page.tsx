import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMasterSetLimitInfo } from "@/lib/masterSetLimit";
import SubscriptionPanel from "@/components/SubscriptionPanel";

const PERKS = [
  "Unlimited Master Sets",
  "Free auto-fill and placeholder PDFs",
  "Unlimited binders",
  "Unlimited binder placeholders",
];

// Where the landing page's Unlimited plan leads: pick monthly or yearly, then
// Stripe checkout. Logged-out visitors are sent to log in first (see
// src/lib/supabase/middleware.ts) and brought back here.
export default async function UpgradePage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const { checkout } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const limit = user
    ? await getMasterSetLimitInfo(supabase, user.id)
    : { ownedCount: 0, unlimited: false, canCreateFree: false, hasBillingHistory: false, freeUntil: null };

  return (
    <div className="max-w-md mx-auto mt-6 flex flex-col gap-5">
      <div>
        <h1 className="font-semibold text-lg flex items-center gap-2 mb-1">
          <Sparkles size={18} className="text-teal" /> Go Unlimited
        </h1>
        <p className="text-sm text-muted">Pick a plan. You can cancel any time from the Store.</p>
      </div>

      {checkout === "success" && (
        <div className="bg-panel-2 border border-teal/40 text-sm rounded-xl px-4 py-3">
          Payment received. Refresh in a moment if this page doesn&apos;t already show it.
        </div>
      )}
      {checkout === "cancelled" && (
        <div className="bg-panel-2 border border-border text-sm text-muted rounded-xl px-4 py-3">
          Checkout cancelled. No charge was made.
        </div>
      )}

      <div className="bg-panel border border-border rounded-2xl p-5 flex flex-col gap-4">
        <ul className="flex flex-col gap-2.5">
          {PERKS.map((perk) => (
            <li key={perk} className="flex items-center gap-2.5 text-sm">
              <Check size={15} className="text-teal shrink-0" /> {perk}
            </li>
          ))}
        </ul>
        <SubscriptionPanel
          unlimited={limit.unlimited}
          hasBillingHistory={limit.hasBillingHistory}
          returnPath="/upgrade"
          freeUntil={limit.freeUntil}
        />
      </div>

      {limit.unlimited && (
        <Link href="/sets/master/new" className="text-sm text-teal font-medium">
          Create a Master Set
        </Link>
      )}
    </div>
  );
}
