"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCurrentUserAdmin } from "@/lib/admin";
import { newTrialEnd } from "@/lib/trial";
import { supplementalCardId } from "@/lib/supplementalCards";
import { parseCustomCardFields, propagateCardEdit } from "@/lib/customCardEdit";

async function requireAdminNotActingOnSelf(targetUserId: string) {
  if (!(await isCurrentUserAdmin())) throw new Error("Admins only");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.id === targetUserId) {
    throw new Error("You can't do this to your own account.");
  }
}

export async function toggleRestricted(userId: string, restricted: boolean) {
  await requireAdminNotActingOnSelf(userId);

  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ is_restricted: restricted }).eq("id", userId);
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
}

// Gives (or takes back) 3 months free, starting now: no checkout, no card,
// and it simply ends. Read by getMasterSetLimitInfo. Unlike restrict/ban,
// self-action is allowed.
export async function toggleFreeTrial(userId: string, enabled: boolean) {
  if (!(await isCurrentUserAdmin())) throw new Error("Admins only");

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { trial_ends_at: enabled ? newTrialEnd() : null },
  });
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
}

// Permanent, no-billing unlimited access — an alternative to the 3 months
// above: granting this takes effect
// immediately (read by getMasterSetLimitInfo), there's no checkout and
// nothing ever bills. Self-action allowed, same reasoning as the trial.
export async function toggleLifetimeFree(userId: string, enabled: boolean) {
  if (!(await isCurrentUserAdmin())) throw new Error("Admins only");

  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ lifetime_free: enabled }).eq("id", userId);
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
}

// Corrects a promo catalog card — including the artist/type used to match
// it to searches — and pushes the fix to every master set checklist and
// collection entry that already has a copy. Returns a value rather than
// throwing so the message survives production error scrubbing.
export async function updateSupplementalCard(formData: FormData): Promise<{ error: string } | { ok: true }> {
  if (!(await isCurrentUserAdmin())) return { error: "Admins only" };

  const parsed = parseCustomCardFields(formData);
  if ("error" in parsed) return parsed;

  const id = String(formData.get("id"));
  const type = String(formData.get("type") ?? "").trim();
  const admin = createAdminClient();

  const { data: existing } = await admin.from("supplemental_cards").select("variation_type").eq("id", id).single();
  if (!existing) return { error: "That card no longer exists." };

  const { error } = await admin
    .from("supplemental_cards")
    .update({ ...parsed, artist: String(formData.get("artist") ?? "").trim() || null, types: type ? [type] : [] })
    .eq("id", id);
  if (error) return { error: error.message };

  const propagateError = await propagateCardEdit(admin, supplementalCardId(id), existing.variation_type, parsed);
  if (propagateError) return { error: propagateError };

  revalidatePath("/admin");
  return { ok: true };
}

// Removes a card from the shared promo catalog so future purchases and
// "Check for new cards" stop including it. Master sets that already picked
// it up keep their checklist row — this doesn't reach into existing sets.
export async function deleteSupplementalCard(id: string) {
  if (!(await isCurrentUserAdmin())) throw new Error("Admins only");

  const { error } = await createAdminClient().from("supplemental_cards").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
}

// Decides on uploaded artwork or a shared design that was held back.
export async function reviewSubmission(kind: "art" | "design", id: string, approve: boolean) {
  if (!(await isCurrentUserAdmin())) throw new Error("Admins only");

  const admin = createAdminClient();
  const { error } =
    kind === "art"
      ? await admin.from("binder_art").update({ status: approve ? "ok" : "rejected" }).eq("id", id)
      : await admin.from("binder_designs").update({ status: approve ? "public" : "rejected" }).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
}

// Uses Supabase Auth's native ban mechanism — enforced at the session
// layer (a banned user can't sign in or refresh a session at all), not
// just an app-code convention. There's no literal "forever" duration, so
// ~100 years stands in for permanent.
export async function toggleBan(userId: string, banned: boolean) {
  await requireAdminNotActingOnSelf(userId);

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: banned ? "876000h" : "none",
  });
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
}
