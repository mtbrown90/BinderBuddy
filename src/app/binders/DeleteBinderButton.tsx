"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteBinder } from "./actions";

export default function DeleteBinderButton({ id, name }: { id: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (confirming) {
    return (
      <span className="flex items-center gap-2 text-xs shrink-0">
        <button
          onClick={() => startTransition(() => deleteBinder(id))}
          disabled={pending}
          className="font-semibold text-bad disabled:opacity-60"
        >
          Delete
        </button>
        <button onClick={() => setConfirming(false)} className="text-muted">
          Cancel
        </button>
      </span>
    );
  }
  return (
    <button
      onClick={() => setConfirming(true)}
      title={`Delete ${name}`}
      className="text-muted hover:text-bad shrink-0"
    >
      <Trash2 size={15} />
    </button>
  );
}
