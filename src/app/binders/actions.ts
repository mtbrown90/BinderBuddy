"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BINDER_LAYOUTS, MAX_PAGES, type BinderSlots } from "@/lib/binders";
import { getBinderAllowance } from "@/lib/binderAllowance";

async function currentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function createBinder(_prev: { error: string } | undefined, formData: FormData) {
  const { supabase, user } = await currentUser();
  if (!user) return { error: "Not signed in." };

  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const pockets = Number(formData.get("pockets"));
  if (!name) return { error: "Give your binder a name." };
  if (!(pockets in BINDER_LAYOUTS)) return { error: "Choose a pocket size." };

  const allowance = await getBinderAllowance(supabase, user.id);
  if (!allowance.canCreate) {
    return { error: "You've used all your binders. Buy a master set for another, or subscribe for unlimited." };
  }

  // Service role: binders has no insert policy, so this check can't be skipped.
  const { data, error } = await createAdminClient()
    .from("binders")
    .insert({ user_id: user.id, name, pockets })
    .select("id")
    .single();
  if (error || !data) return { error: "Couldn't create the binder. Try again in a moment." };

  redirect(`/binders/${data.id}`);
}

export async function saveBinder(
  id: string,
  pages: number,
  slots: BinderSlots
): Promise<{ error: string } | { ok: true }> {
  const { supabase, user } = await currentUser();
  if (!user) return { error: "Not signed in." };
  if (!Number.isInteger(pages) || pages < 1 || pages > MAX_PAGES) return { error: "Too many pages." };

  // Keep only the fields we store, whatever the browser sent.
  const clean: BinderSlots = {};
  for (const [position, card] of Object.entries(slots)) {
    const i = Number(position);
    if (!Number.isInteger(i) || i < 0 || i >= pages * 16) continue;
    clean[i] = {
      id: String(card.id).slice(0, 120),
      name: String(card.name).slice(0, 120),
      set: String(card.set ?? "").slice(0, 120),
      image: card.image ? String(card.image).slice(0, 500) : null,
    };
  }

  const { data, error } = await supabase
    .from("binders")
    .update({ pages, slots: clean, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { error: "Couldn't save. Check your connection and try again." };
  return { ok: true };
}

export async function deleteBinder(id: string) {
  const { supabase } = await currentUser();
  await supabase.from("binders").delete().eq("id", id);
  revalidatePath("/binders");
}
