import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { isCurrentUserAdmin } from "@/lib/admin";

// $4.99/month or $49.99/year for unlimited master sets. Priced inline
// (recurring price_data) rather than a pre-made Stripe Price object, same
// "no Dashboard setup needed" approach the rest of this app's checkouts
// use — client_reference_id is Stripe's own field for tying a
// subscription checkout back to a user id, read off the session/
// subscription objects directly in the webhook (a subscription is
// ongoing account state, not a one-shot purchase row like the others).
const PRICES: Record<"month" | "year", number> = { month: 499, year: 4999 };

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  // Only the pages that show the Subscribe panel can be returned to.
  const returnPath = body?.returnPath === "/upgrade" ? "/upgrade" : "/sets/master/new";

  // Admins already have unlimited access without a subscription (see
  // getMasterSetLimitInfo) — the Subscribe panel hides this button for
  // them, but guard the endpoint itself too.
  if (await isCurrentUserAdmin()) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
    return NextResponse.json({ url: `${appUrl}${returnPath}?checkout=success` });
  }

  const interval = body?.interval === "year" ? "year" : body?.interval === "month" ? "month" : null;
  if (!interval) {
    return NextResponse.json({ error: "interval must be 'month' or 'year'" }, { status: 400 });
  }

  // Codes (e.g. 3 months free) are offered on a first monthly subscription
  // only. On the yearly plan a 3-month code would discount the whole first
  // year, and a returning subscriber shouldn't get free months again.
  const { data: profileRows } = await supabase.rpc("get_own_subscription_info");
  const allowCodes = interval === "month" && !profileRows?.[0]?.stripe_customer_id;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;

  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: PRICES[interval],
            recurring: { interval },
            product_data: { name: "BinderBuddy — Unlimited master sets" },
          },
          quantity: 1,
        },
      ],
      allow_promotion_codes: allowCodes,
      client_reference_id: user.id,
      success_url: `${appUrl}${returnPath}?checkout=success`,
      cancel_url: `${appUrl}${returnPath}?checkout=cancelled`,
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Stripe checkout failed" },
      { status: 500 }
    );
  }
}
