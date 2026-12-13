import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCurrentUserAdmin } from "@/lib/admin";

// The only way uploaded images are served. Owners see their own (unless
// rejected), others only once it's approved and part of a shared design, and
// admins see everything so they can review it.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const admin = createAdminClient();
  const { data: art } = await admin.from("binder_art").select("user_id, path, status, shared").eq("id", id).maybeSingle();
  const allowed =
    art &&
    ((art.user_id === user.id && art.status !== "rejected") ||
      (art.shared && art.status === "ok") ||
      (await isCurrentUserAdmin()));
  if (!allowed) return new Response("Not found", { status: 404 });

  const { data: file } = await admin.storage.from("binder-art").download(art.path);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" },
  });
}
