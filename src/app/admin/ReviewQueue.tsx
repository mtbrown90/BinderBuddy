"use client";

import { useState, useTransition } from "react";
import { artImage, type BinderSlots, type Pockets } from "@/lib/binders";
import BinderPagePreview from "@/components/BinderPagePreview";
import { reviewSubmission } from "./actions";

export type HeldArt = { id: string; title: string; reason: string | null };
export type HeldDesign = {
  id: string;
  title: string;
  description: string;
  reason: string | null;
  pockets: Pockets;
  slots: BinderSlots;
};

function Decide({ kind, id }: { kind: "art" | "design"; id: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const decide = (approve: boolean) =>
    startTransition(async () => {
      try {
        await reviewSubmission(kind, id, approve);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      }
    });

  return (
    <div className="flex items-center gap-4 text-xs font-semibold">
      <button onClick={() => decide(true)} disabled={pending} className="text-good disabled:opacity-60">
        Approve
      </button>
      <button onClick={() => decide(false)} disabled={pending} className="text-bad disabled:opacity-60">
        Reject
      </button>
      {error && <span className="text-bad">{error}</span>}
    </div>
  );
}

export default function ReviewQueue({ art, designs }: { art: HeldArt[]; designs: HeldDesign[] }) {
  return (
    <div className="mb-8">
      <h2 className="font-semibold text-sm mb-3">Binder review</h2>
      {art.length + designs.length === 0 ? (
        <div className="text-muted text-sm text-center py-6 bg-panel border border-border rounded-2xl">
          Nothing waiting for review.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {art.map((a) => (
            <div key={a.id} className="flex flex-col gap-2 bg-panel border border-border rounded-xl p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={artImage(a.id)} alt={a.title || "Uploaded artwork"} className="w-full aspect-square object-contain" />
              <div className="text-xs">
                <div className="font-semibold">{a.title || "Untitled artwork"}</div>
                <div className="text-muted">{a.reason}</div>
              </div>
              <Decide kind="art" id={a.id} />
            </div>
          ))}
          {designs.map((d) => (
            <div key={d.id} className="flex flex-col gap-2 bg-panel border border-border rounded-xl p-3">
              <BinderPagePreview pockets={d.pockets} slots={d.slots} />
              <div className="text-xs">
                <div className="font-semibold">{d.title}</div>
                <div>{d.description}</div>
                <div className="text-muted">{d.reason}</div>
              </div>
              <Decide kind="design" id={d.id} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
