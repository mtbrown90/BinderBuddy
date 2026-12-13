// Automatic checks on what users upload or publish, using OpenAI's free
// moderation endpoint. Server-side only.
//
// Everything here fails closed: a flagged result, a missing API key or a
// service that's down all send the item to an admin instead of publishing.
//
// Known gap: for pictures the free check covers sexual, violent and
// self-harm content only. It does not read words or recognise hate symbols
// drawn inside an image, so the Report button is the backstop for those.

export type Verdict = { ok: true } | { ok: false; reason: string };

// Plain swearing and slurs in typed text, which moderation doesn't flag on its own.
const BLOCKED =
  /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fagg\w*|retard\w*|whore|slut|porn\w*|nazi\w*|rape\w*)\b/i;

async function moderate(input: unknown, what: "Text" | "Image"): Promise<Verdict> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { ok: false, reason: `${what} check isn't set up` };
  try {
    const res = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "omni-moderation-latest", input }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return { ok: false, reason: `${what} check was unavailable` };
    const json = (await res.json()) as { results?: { flagged: boolean; categories: Record<string, boolean> }[] };
    const result = json.results?.[0];
    if (!result) return { ok: false, reason: `${what} check was unavailable` };
    if (!result.flagged) return { ok: true };
    const found = Object.keys(result.categories).filter((c) => result.categories[c]);
    return { ok: false, reason: `${what} flagged: ${found.join(", ")}` };
  } catch {
    return { ok: false, reason: `${what} check was unavailable` };
  }
}

export async function scanText(text: string): Promise<Verdict> {
  if (!text.trim()) return { ok: true };
  if (BLOCKED.test(text)) return { ok: false, reason: "Contains a blocked word" };
  return moderate(text, "Text");
}

export async function scanImage(jpeg: Buffer): Promise<Verdict> {
  return moderate(
    [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } }],
    "Image"
  );
}
