"use client";

import { useEffect, useState } from "react";
import { BINDER_LAYOUTS, ART_PREFIX, artImage, type BinderCard, type Pockets } from "@/lib/binders";

type Art = { id: string; title: string; status: "ok" | "review" | "rejected" };
const SIZES = [
  [1, 1],
  [2, 1],
  [1, 2],
  [2, 2],
  [3, 1],
  [3, 2],
  [3, 3],
  [4, 1],
  [4, 2],
  [4, 4],
];

// Shrinks a picture in the browser, so big photos upload quickly.
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("unreadable"))), "image/jpeg", 0.85)
  );
}

export default function ArtPanel({
  pockets,
  selectedId,
  onPick,
}: {
  pockets: Pockets;
  selectedId: string | null;
  onPick: (card: BinderCard) => void;
}) {
  const { cols, rows } = BINDER_LAYOUTS[pockets];
  const sizes = SIZES.filter(([w, h]) => w <= cols && h <= rows);
  const [art, setArt] = useState<Art[]>([]);
  const [size, setSize] = useState("1x1");
  const [message, setMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/binder-art")
      .then((r) => r.json())
      .then((j) => !cancelled && setArt(j.art ?? []))
      .catch(() => !cancelled && setMessage("Couldn't load your artwork."));
    return () => {
      cancelled = true;
    };
  }, []);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || !file.size) return setMessage("Choose an image first.");
    setUploading(true);
    setMessage("Uploading and checking…");
    try {
      data.set("file", await shrink(file), "art.jpg");
      const res = await fetch("/api/binder-art", { method: "POST", body: data });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Upload failed.");
      setArt((list) => [json.art, ...list]);
      setMessage(
        json.art.status === "ok" ? "Added." : "Uploaded. It's waiting for a quick review before you can use it."
      );
      form.reset();
    } catch (err) {
      setMessage(err instanceof Error && err.message !== "unreadable" ? err.message : "Use a JPG or PNG image.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bg-panel border border-border rounded-2xl p-3 flex flex-col gap-3">
      <h2 className="font-semibold text-sm">Artwork</h2>
      <form onSubmit={upload} className="flex flex-col gap-2 text-xs text-muted">
        <input type="file" name="file" accept="image/png,image/jpeg,image/webp" className="text-ink" />
        <input
          name="title"
          maxLength={60}
          placeholder="Title (optional)"
          className="bg-panel-2 border border-border rounded-lg px-3 py-2 text-ink text-sm"
        />
        <label className="flex items-start gap-2">
          <input type="checkbox" name="agreed" value="yes" required className="mt-0.5" />
          <span>I made this image or have the right to use it, and it&apos;s suitable for all ages.</span>
        </label>
        <button
          type="submit"
          disabled={uploading}
          className="self-start bg-panel-2 border border-border rounded-lg px-3 py-2 font-semibold text-ink disabled:opacity-60"
        >
          {uploading ? "Uploading…" : "Upload"}
        </button>
      </form>
      {message && <p className="text-xs text-muted">{message}</p>}

      {art.length > 0 && (
        <>
          <label className="flex items-center gap-2 text-xs text-muted">
            Size in pockets (wide × tall)
            <select
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="bg-panel-2 border border-border rounded-lg px-2 py-1 text-ink"
            >
              {sizes.map(([w, h]) => (
                <option key={`${w}x${h}`} value={`${w}x${h}`}>
                  {w} × {h}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {art.map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={a.status !== "ok"}
                onClick={() => {
                  const [w, h] = size.split("x").map(Number);
                  onPick({ id: ART_PREFIX + a.id, name: a.title || "Artwork", set: "", image: artImage(a.id), w, h });
                }}
                className={`rounded-md overflow-hidden text-left ${selectedId === ART_PREFIX + a.id ? "ring-2 ring-ink" : ""}`}
              >
                {a.status === "rejected" ? (
                  <span className="flex aspect-square items-center justify-center bg-panel-2 text-[10px] text-muted">
                    Not allowed
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={artImage(a.id)}
                    alt={a.title || "Artwork"}
                    className={`w-full aspect-square object-cover ${a.status === "ok" ? "" : "opacity-40"}`}
                  />
                )}
                <span className="block text-[10px] text-muted truncate">
                  {a.status === "review" ? "In review" : a.title}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
