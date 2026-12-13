import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { scanImage, scanText } from "@/lib/moderation";

export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;
// Keeps one account from filling storage or the review queue.
const DAILY_LIMIT = 20;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

// The signed-in user's own uploads.
export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("binder_art")
    .select("id, title, status")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return fail("Couldn't load your artwork.", 502);
  return NextResponse.json({ art: data });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Not signed in.", 401);
  const { data: restricted } = await supabase.rpc("is_current_user_restricted");
  if (restricted) return fail("Your account can't upload right now.", 403);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("Choose an image to upload.");
  if (form?.get("agreed") !== "yes") return fail("Please confirm you have the right to use this image.");
  if (file.size > MAX_BYTES) return fail("That image is too large. Use one under 4 MB.");
  const title = String(form.get("title") ?? "").trim().slice(0, 60);

  const admin = createAdminClient();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("binder_art")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", dayAgo);
  if ((count ?? 0) >= DAILY_LIMIT) return fail(`You can upload ${DAILY_LIMIT} images a day. Try again tomorrow.`, 429);

  // Re-encoding proves it really is an image and drops hidden metadata
  // (such as where a photo was taken).
  let jpeg: Buffer;
  try {
    jpeg = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    return fail("That file isn't an image we can read. Use a JPG or PNG.");
  }

  const [image, text] = await Promise.all([scanImage(jpeg), scanText(title)]);
  const problem = !image.ok ? image.reason : !text.ok ? text.reason : null;

  const id = crypto.randomUUID();
  const path = `${user.id}/${id}.jpg`;
  const { error: uploadError } = await admin.storage
    .from("binder-art")
    .upload(path, jpeg, { contentType: "image/jpeg" });
  if (uploadError) return fail("Couldn't save the image. Try again in a moment.", 502);

  const status = problem ? "review" : "ok";
  const { error } = await admin
    .from("binder_art")
    .insert({ id, user_id: user.id, title, path, status, reason: problem });
  if (error) {
    await admin.storage.from("binder-art").remove([path]);
    return fail("Couldn't save the image. Try again in a moment.", 502);
  }
  return NextResponse.json({ art: { id, title, status } });
}
