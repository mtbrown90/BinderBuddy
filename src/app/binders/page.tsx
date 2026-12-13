import Link from "next/link";
import { BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getBinderAllowance } from "@/lib/binderAllowance";
import NewBinderForm from "./NewBinderForm";
import DeleteBinderButton from "./DeleteBinderButton";

export default async function BindersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: binders, error }, allowance] = await Promise.all([
    supabase.from("binders").select("id, name, pockets, pages").order("created_at"),
    getBinderAllowance(supabase, user.id),
  ]);

  return (
    <div>
      <h1 className="font-semibold text-lg flex items-center gap-2 mb-1">
        <BookOpen size={18} className="text-amber" /> Binder planner
      </h1>
      <p className="text-sm text-muted mb-5">
        {allowance.unlimited
          ? "Unlimited binders."
          : `${allowance.used} of ${allowance.allowed} binder${allowance.allowed === 1 ? "" : "s"} used. Each master set you buy adds one.`}
      </p>

      {error ? (
        <p className="text-sm text-bad">Couldn&apos;t load your binders. Reload to try again.</p>
      ) : (
        <div className="flex flex-col gap-2 mb-5">
          {(binders ?? []).map((b) => (
            <div key={b.id} className="flex items-center gap-3 bg-panel border border-border rounded-xl p-3">
              <Link href={`/binders/${b.id}`} className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">{b.name}</div>
                <div className="text-xs text-muted">
                  {b.pockets} pockets · {b.pages} page{b.pages === 1 ? "" : "s"}
                </div>
              </Link>
              <DeleteBinderButton id={b.id} name={b.name} />
            </div>
          ))}
        </div>
      )}

      <Link href="/binders/designs" className="inline-block text-sm font-semibold text-teal mb-4">
        Browse shared page designs
      </Link>

      {allowance.canCreate ? (
        <NewBinderForm />
      ) : (
        <p className="text-sm text-muted bg-panel border border-border rounded-2xl p-4">
          Want another binder?{" "}
          <Link href="/sets/master/new" className="text-teal font-medium">
            Buy a master set or subscribe
          </Link>
          .
        </p>
      )}
    </div>
  );
}
