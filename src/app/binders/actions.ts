"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ART_PREFIX,
  BINDER_LAYOUTS,
  MAX_PAGES,
  artImage,
  fits,
  isArt,
  type BinderCard,
  type BinderSlots,
  type Pockets,
} from "@/lib/binders";
import { scanText } from "@/lib/moderation";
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
    const id = String(card.id).slice(0, 120);
    const art = id.startsWith(ART_PREFIX);
    const span = (n: unknown) => Math.min(4, Math.max(1, Math.floor(Number(n)) || 1));
    clean[i] = {
      id,
      name: String(card.name).slice(0, 120),
      set: String(card.set ?? "").slice(0, 120),
      // Artwork is only ever loaded from our own checked route.
      image: art ? artImage(id.slice(ART_PREFIX.length)) : card.image ? String(card.image).slice(0, 500) : null,
      ...(art ? { w: span(card.w), h: span(card.h) } : {}),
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

// Publishes one page of a binder for others to search and copy. Only things
// we can vouch for go in: catalog cards (name and picture taken from the
// catalog, not from the browser) and artwork that passed its check.
export async function shareDesign(input: {
  binderId: string;
  page: number;
  title: string;
  description: string;
  agreed: boolean;
}): Promise<{ error: string } | { status: "public" | "review" }> {
  const { supabase, user } = await currentUser();
  if (!user) return { error: "Not signed in." };
  const { data: restricted } = await supabase.rpc("is_current_user_restricted");
  if (restricted) return { error: "Your account can't share right now." };
  if (!input.agreed) return { error: "Please confirm you have the right to share this design." };
  const title = input.title.trim().slice(0, 60);
  const description = input.description.trim().slice(0, 300);
  if (!title) return { error: "Give your design a title." };

  const { data: binder } = await supabase.from("binders").select("pockets, slots").eq("id", input.binderId).maybeSingle();
  if (!binder) return { error: "Binder not found." };
  const pockets = binder.pockets as Pockets;
  const first = input.page * pockets;
  const items = Object.entries(binder.slots as BinderSlots).filter(
    ([at]) => Number(at) >= first && Number(at) < first + pockets
  );

  const admin = createAdminClient();
  const cardIds = items.filter(([, c]) => !isArt(c)).map(([, c]) => c.id);
  const artIds = items.filter(([, c]) => isArt(c)).map(([, c]) => c.id.slice(ART_PREFIX.length));
  const [{ data: cards }, { data: art }] = await Promise.all([
    supabase.from("catalog_cards").select("id, name, number, image_small, catalog_sets(name)").in("id", cardIds),
    admin.from("binder_art").select("id, user_id, status, shared").in("id", artIds),
  ]);
  const catalog = new Map((cards ?? []).map((c) => [c.id, c]));
  const usable = new Set(
    (art ?? []).filter((r) => r.status === "ok" && (r.user_id === user.id || r.shared)).map((r) => r.id)
  );
  if (artIds.some((id) => !usable.has(id))) {
    return { error: "Some artwork on this page is still waiting for review, so it can't be shared yet." };
  }

  const slots: BinderSlots = {};
  for (const [at, item] of items) {
    const position = Number(at) - first;
    if (isArt(item)) {
      slots[position] = { ...item, name: "Artwork", set: "", image: artImage(item.id.slice(ART_PREFIX.length)) };
      continue;
    }
    const c = catalog.get(item.id);
    if (!c) continue; // hand-added cards aren't in the catalog
    slots[position] = {
      id: c.id,
      name: c.name,
      set: `${(c.catalog_sets as unknown as { name: string } | null)?.name ?? ""} #${c.number ?? ""}`,
      image: c.image_small,
    };
  }
  const shared = Object.values(slots);
  if (shared.length === 0) return { error: "Add some cards or artwork to this page first." };

  const verdict = await scanText(`${title}\n${description}`);
  const status = verdict.ok ? "public" : "review";
  const { error } = await admin.from("binder_designs").insert({
    user_id: user.id,
    title,
    description,
    pockets,
    slots,
    search_text: [title, description, ...shared.map((c) => c.name)].join(" ").toLowerCase(),
    status,
    reason: verdict.ok ? null : verdict.reason,
  });
  if (error) return { error: "Couldn't share the design. Try again in a moment." };
  if (artIds.length) await admin.from("binder_art").update({ shared: true }).in("id", artIds);

  revalidatePath("/binders/designs");
  return { status };
}

// Adds a shared page to the end of one of the user's binders.
export async function copyDesign(designId: string, binderId: string): Promise<{ error: string } | { ok: true }> {
  const { supabase, user } = await currentUser();
  if (!user) return { error: "Not signed in." };
  const [{ data: design }, { data: binder }] = await Promise.all([
    supabase.from("binder_designs").select("pockets, slots").eq("id", designId).maybeSingle(),
    supabase.from("binders").select("pockets, pages, slots").eq("id", binderId).maybeSingle(),
  ]);
  if (!design || !binder) return { error: "That design or binder is no longer available." };
  if (design.pockets !== binder.pockets) return { error: "That binder has a different pocket size." };

  // A brand-new, empty binder takes the design as its first page.
  const slots = binder.slots as BinderSlots;
  const empty = binder.pages === 1 && Object.keys(slots).length === 0;
  const page = empty ? 0 : binder.pages;
  if (page >= MAX_PAGES) return { error: "That binder is full." };

  const next: BinderSlots = { ...slots };
  for (const [at, item] of Object.entries(design.slots as Record<string, BinderCard>)) {
    const position = page * binder.pockets + Number(at);
    if (fits(next, position, item, binder.pockets as Pockets)) next[position] = item;
  }
  const { error } = await supabase
    .from("binders")
    .update({ slots: next, pages: page + 1, updated_at: new Date().toISOString() })
    .eq("id", binderId);
  if (error) return { error: "Couldn't copy the design. Try again in a moment." };
  revalidatePath(`/binders/${binderId}`);
  return { ok: true };
}

// A report hides the design until an admin has looked at it.
export async function reportDesign(designId: string): Promise<{ error: string } | { ok: true }> {
  const { supabase, user } = await currentUser();
  if (!user) return { error: "Not signed in." };
  const { data: design } = await supabase.from("binder_designs").select("user_id").eq("id", designId).maybeSingle();
  if (!design || design.user_id === user.id) return { error: "That design can't be reported." };

  const admin = createAdminClient();
  const { error } = await admin.from("binder_reports").insert({ design_id: designId, user_id: user.id });
  // Reporting the same design twice doesn't hide it again after a review.
  if (error) return { error: "You've already reported this design." };
  await admin.from("binder_designs").update({ status: "review", reason: "Reported by a user" }).eq("id", designId);
  revalidatePath("/binders/designs");
  return { ok: true };
}

export async function deleteDesign(designId: string): Promise<void> {
  const { user } = await currentUser();
  if (!user) return;
  await createAdminClient().from("binder_designs").delete().eq("id", designId).eq("user_id", user.id);
  revalidatePath("/binders/designs");
}
