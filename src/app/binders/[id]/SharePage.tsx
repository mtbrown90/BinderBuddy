"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { shareDesign } from "../actions";

export default function SharePage({ binderId, page }: { binderId: string; page: number }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = "bg-panel-2 border border-border rounded-lg px-3 py-2 text-ink text-sm";

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-teal">
        Share this page
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const result = await shareDesign({ binderId, page, title, description, agreed });
          if ("error" in result) return setMessage(result.error);
          setMessage(result.status === "public" ? "Shared." : "Sent for review. It'll appear once approved.");
          setTitle("");
          setDescription("");
          setAgreed(false);
        });
      }}
      className="w-full flex flex-col gap-2 bg-panel border border-border rounded-2xl p-3 text-xs text-muted"
    >
      <h2 className="font-semibold text-sm text-ink">Share page {page + 1}</h2>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required placeholder="Title" className={input} />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={300}
        rows={2}
        placeholder="Description, e.g. the Pokémon or theme (optional)"
        className={input}
      />
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required className="mt-0.5" />
        <span>I have the right to share this design, and it&apos;s suitable for all ages.</span>
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="brand-gradient text-[#0b0c14] font-bold rounded-lg px-4 py-2 disabled:opacity-60">
          {pending ? "Sharing…" : "Share"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-2">
          Close
        </button>
        <Link href="/binders/designs" className="ml-auto self-center text-teal font-semibold">
          See shared designs
        </Link>
      </div>
      {message && <p>{message}</p>}
    </form>
  );
}
