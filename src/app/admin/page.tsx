import Link from "next/link";
import { redirect } from "next/navigation";
import { isCurrentUserAdmin } from "@/lib/admin";
import { activeTrialEnd } from "@/lib/trial";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminUserRow } from "@/types";
import { listSupplementalCards } from "@/lib/supplementalCards";
import AdminUserTable from "./AdminUserTable";
import PromoCatalog from "./PromoCatalog";
import ReviewQueue, { type HeldDesign } from "./ReviewQueue";

const SECTIONS = [
  { id: "review", label: "Under Review" },
  { id: "cards", label: "Custom Cards" },
  { id: "users", label: "Users" },
] as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  if (!(await isCurrentUserAdmin())) redirect("/");
  const { section: requested } = await searchParams;
  const section = SECTIONS.find((s) => s.id === requested)?.id ?? "review";

  const admin = createAdminClient();

  const [{ data: authData, error: authError }, { data: profileRows, error: profileError }] = await Promise.all([
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin
      .from("profiles")
      .select("id, username, is_admin, is_restricted, lifetime_free, created_at"),
  ]);

  if (authError || profileError) {
    return (
      <div className="text-bad text-sm text-center py-12 bg-panel border border-border rounded-2xl">
        Couldn&apos;t load users: {authError?.message ?? profileError?.message}
      </div>
    );
  }

  const profileById = new Map((profileRows ?? []).map((p) => [p.id, p]));

  const users: AdminUserRow[] = authData.users.map((u) => {
    const profile = profileById.get(u.id);
    return {
      id: u.id,
      email: u.email ?? null,
      username: profile?.username ?? null,
      created_at: profile?.created_at ?? u.created_at,
      is_admin: profile?.is_admin ?? false,
      is_restricted: profile?.is_restricted ?? false,
      banned: Boolean(u.banned_until),
      trial_ends_at: activeTrialEnd(u.app_metadata),
      lifetime_free: profile?.lifetime_free ?? false,
    };
  });

  const promoCards = await listSupplementalCards(admin);
  const [{ data: heldArt }, { data: heldDesigns }] = await Promise.all([
    admin.from("binder_art").select("id, title, reason").eq("status", "review").order("created_at"),
    admin
      .from("binder_designs")
      .select("id, title, description, reason, pockets, slots")
      .eq("status", "review")
      .order("created_at"),
  ]);

  const counts = {
    review: (heldArt?.length ?? 0) + (heldDesigns?.length ?? 0),
    cards: promoCards.length,
    users: users.length,
  };

  return (
    <div>
      <h1 className="font-semibold text-lg mb-1">Admin</h1>
      <p className="text-sm text-muted mb-4">Review uploads, and manage custom cards and user accounts.</p>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2 mb-5">
        {SECTIONS.map((s) => (
          <Link
            key={s.id}
            href={`/admin?section=${s.id}`}
            aria-current={s.id === section ? "page" : undefined}
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${
              s.id === section ? "border-teal bg-panel-2 text-ink" : "border-border text-muted hover:text-ink"
            }`}
          >
            {s.label}
            <span
              className={`text-xs ${s.id === "review" && counts.review > 0 ? "text-amber" : "text-muted"}`}
            >
              {counts[s.id]}
            </span>
          </Link>
        ))}
      </nav>
      {section === "review" && <ReviewQueue art={heldArt ?? []} designs={(heldDesigns ?? []) as HeldDesign[]} />}
      {section === "cards" && <PromoCatalog cards={promoCards} />}
      {section === "users" && <AdminUserTable users={users} />}
    </div>
  );
}
