import { NextRequest } from "next/server";
import { PDFDocument, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb } from "pdf-lib";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMasterSetLimitInfo } from "@/lib/masterSetLimit";
import { ART_PREFIX, isArt, type BinderSlots } from "@/lib/binders";

// US letter, nine card-sized (2.5in x 3.5in) pieces a sheet.
const PAGE = { w: 612, h: 792 };
const CARD = { w: 180, h: 252 };
const MARGIN = { x: 36, y: 18 };

// Prints the artwork in a binder. A piece spanning several pockets is cut
// into one card-sized tile per pocket, since pockets have seams between them.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const { unlimited } = await getMasterSetLimitInfo(supabase, user.id);
  if (!unlimited) return new Response("Printing artwork is part of the subscription.", { status: 403 });

  const { data: binder } = await supabase.from("binders").select("slots").eq("id", id).maybeSingle();
  if (!binder) return new Response("Binder not found", { status: 404 });
  const pieces = Object.values(binder.slots as BinderSlots).filter(isArt);

  const admin = createAdminClient();
  const pdf = await PDFDocument.create();
  let sheet = pdf.addPage([PAGE.w, PAGE.h]);
  let used = 0;

  for (const piece of pieces) {
    const { data: art } = await admin
      .from("binder_art")
      .select("user_id, path, status, shared")
      .eq("id", piece.id.slice(ART_PREFIX.length))
      .maybeSingle();
    if (!art || art.status !== "ok" || (art.user_id !== user.id && !art.shared)) continue;
    const { data: file } = await admin.storage.from("binder-art").download(art.path);
    if (!file) continue;
    const image = await pdf.embedJpg(await file.arrayBuffer());

    const w = piece.w ?? 1;
    const h = piece.h ?? 1;
    // Fill the whole area, cropping whatever overhangs.
    const scale = Math.max((w * CARD.w) / image.width, (h * CARD.h) / image.height);
    const size = { width: image.width * scale, height: image.height * scale };

    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        if (used === 9) {
          sheet = pdf.addPage([PAGE.w, PAGE.h]);
          used = 0;
        }
        const x = MARGIN.x + (used % 3) * CARD.w;
        const y = PAGE.h - MARGIN.y - (Math.floor(used / 3) + 1) * CARD.h;
        used++;
        sheet.pushOperators(pushGraphicsState(), rectangle(x, y, CARD.w, CARD.h), clip(), endPath());
        sheet.drawImage(image, {
          x: x - col * CARD.w - (size.width - w * CARD.w) / 2,
          // PDF counts up from the bottom; tile rows count down from the top.
          y: y - (h - 1 - row) * CARD.h - (size.height - h * CARD.h) / 2,
          ...size,
        });
        sheet.pushOperators(popGraphicsState());
        sheet.drawRectangle({ x, y, width: CARD.w, height: CARD.h, borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 0.5 });
      }
    }
  }

  if (used === 0) return new Response("There's no artwork in this binder to print.", { status: 400 });
  return new Response(Buffer.from(await pdf.save()), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="binder-artwork.pdf"' },
  });
}
