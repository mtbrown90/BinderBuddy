"use client";

import { useActionState, useState } from "react";
import { BINDER_LAYOUTS, type Pockets } from "@/lib/binders";
import { createBinder } from "./actions";

export default function NewBinderForm() {
  const [state, formAction, pending] = useActionState(createBinder, undefined);
  const [pockets, setPockets] = useState<Pockets>(9);
  const [name, setName] = useState("");

  return (
    <form action={formAction} className="flex flex-col gap-3 bg-panel border border-border rounded-2xl p-4">
      <h2 className="font-semibold text-sm">New binder</h2>
      <label className="flex flex-col gap-1.5 text-xs text-muted">
        Name
        <input
          name="name"
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Piplup binder"
          className="bg-panel-2 border border-border rounded-lg px-3 py-2 text-ink text-sm"
        />
      </label>
      <input type="hidden" name="pockets" value={pockets} />
      <div className="flex flex-col gap-1.5 text-xs text-muted">
        Pockets per page
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(BINDER_LAYOUTS).map(Number) as Pockets[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPockets(p)}
              className={`flex flex-col items-center gap-2 rounded-lg py-3 border ${
                p === pockets ? "bg-panel-2 border-teal text-ink" : "border-border text-muted"
              }`}
            >
              <span
                className="grid gap-0.5"
                style={{ gridTemplateColumns: `repeat(${BINDER_LAYOUTS[p].cols}, 7px)` }}
              >
                {Array.from({ length: p }, (_, i) => (
                  <span key={i} className="h-[10px] rounded-[1px] bg-current opacity-60" />
                ))}
              </span>
              <span className="text-xs font-semibold">{p}</span>
            </button>
          ))}
        </div>
      </div>
      {state?.error && <p className="text-bad text-sm">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="brand-gradient text-[#0b0c14] font-bold rounded-lg py-2.5 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create binder"}
      </button>
    </form>
  );
}
