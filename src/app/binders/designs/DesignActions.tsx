"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { copyDesign, deleteDesign, reportDesign } from "../actions";

export default function DesignActions({
  id,
  mine,
  binders,
  pockets,
}: {
  id: string;
  mine: boolean;
  binders: { id: string; name: string }[];
  pockets: number;
}) {
  const [binderId, setBinderId] = useState(binders[0]?.id ?? "");
  const [message, setMessage] = useState<React.ReactNode>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2 text-xs">
      {binders.length === 0 ? (
        <p className="text-muted">
          <Link href="/binders" className="text-teal font-semibold">
            Make a {pockets}-pocket binder
          </Link>{" "}
          to copy this.
        </p>
      ) : (
        <div className="flex gap-2">
          <select
            value={binderId}
            onChange={(e) => setBinderId(e.target.value)}
            aria-label="Binder to copy into"
            className="flex-1 min-w-0 bg-panel-2 border border-border rounded-lg px-2 py-1.5 text-ink"
          >
            {binders.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await copyDesign(id, binderId);
                setMessage(
                  "error" in result ? (
                    result.error
                  ) : (
                    <Link href={`/binders/${binderId}`} className="text-teal font-semibold">
                      Copied. Open the binder
                    </Link>
                  )
                );
              })
            }
            className="bg-panel-2 border border-border rounded-lg px-3 py-1.5 font-semibold text-ink disabled:opacity-60"
          >
            Copy
          </button>
        </div>
      )}
      <div className="flex items-center justify-between text-muted">
        <span>{message}</span>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (mine && !confirming) return setConfirming(true);
            startTransition(async () => {
              if (mine) return deleteDesign(id);
              const result = await reportDesign(id);
              setMessage("error" in result ? result.error : "Reported. It's hidden until checked.");
            });
          }}
          className="ml-auto hover:text-bad"
        >
          {mine ? (confirming ? "Confirm delete" : "Delete") : "Report"}
        </button>
      </div>
    </div>
  );
}
