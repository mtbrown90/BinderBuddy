"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { VARIATION_TYPES } from "@/types";
import { POKEMON_TYPES } from "@/lib/pokemontcg";

export type EditableCard = {
  name: string;
  setName: string;
  cardNumber: string;
  setPrintedTotal: string;
  imageUrl: string;
  variationType: string;
  marketPrice: string;
  artist?: string;
  type?: string;
};

const inputClass = "bg-panel-2 border border-border rounded-lg px-3 py-2 text-ink text-sm";

// Shared by the master set grid (fixing a custom card in place) and the
// Admin promo catalog. The parent supplies onSave, which calls the right
// server action and reports back a plain {error} / {ok} value.
export default function EditCustomCardModal({
  initial,
  showMatchingFields,
  onSave,
  onClose,
}: {
  initial: EditableCard;
  // Artist + energy type, which decide which searches a promo catalog card
  // matches — only meaningful when editing a catalog entry directly.
  showMatchingFields?: boolean;
  onSave: (formData: FormData) => Promise<{ error: string } | { ok: true }>;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await onSave(formData);
      if ("error" in result) setError(result.error);
      else onClose();
    });
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-5" onClick={onClose}>
      <div
        className="bg-panel border border-border rounded-2xl w-full max-w-sm max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="font-semibold">Edit card</div>
          <button onClick={onClose} className="text-muted shrink-0">
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            // Not a form action: React resets uncontrolled fields after an
            // action finishes, which would wipe the user's edits on an error.
            e.preventDefault();
            handleSubmit(new FormData(e.currentTarget));
          }}
          className="flex flex-col gap-3 px-5 py-4"
        >
          <label className="flex flex-col gap-1.5 text-xs text-muted">
            Card name
            <input name="name" required defaultValue={initial.name} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-muted">
            Set / promo name
            <input name="setName" defaultValue={initial.setName} className={inputClass} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-muted">
              Card number
              <input name="cardNumber" defaultValue={initial.cardNumber} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-muted">
              Printed total
              <input
                name="setPrintedTotal"
                type="number"
                min={1}
                defaultValue={initial.setPrintedTotal}
                className={inputClass}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5 text-xs text-muted">
            Image URL
            <input name="imageUrl" defaultValue={initial.imageUrl} className={inputClass} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-muted">
              Variation type
              <input
                name="variationType"
                list="edit-variation-suggestions"
                defaultValue={initial.variationType}
                className={inputClass}
              />
              <datalist id="edit-variation-suggestions">
                {VARIATION_TYPES.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-muted">
              Market price ($)
              <input
                name="marketPrice"
                type="number"
                step="0.01"
                min={0}
                defaultValue={initial.marketPrice}
                className={inputClass}
              />
            </label>
          </div>
          {showMatchingFields && (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-muted">
                Artist
                <input name="artist" defaultValue={initial.artist ?? ""} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-muted">
                Energy type
                <select name="type" defaultValue={initial.type ?? ""} className={inputClass}>
                  <option value="">None</option>
                  {POKEMON_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <p className="text-[11px] text-muted">
            Corrections apply everywhere this card appears, including any checklists and collections that
            already have it, if it&apos;s in the shared promo catalog.
          </p>
          {error && <p className="text-bad text-sm">{error}</p>}
          <div className="flex gap-2 mt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 text-sm font-semibold border border-border rounded-lg py-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="flex-1 brand-gradient text-[#0b0c14] font-bold rounded-lg py-2 text-sm disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
