"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { BINDER_LAYOUTS, MAX_PAGES, type Binder, type BinderCard, type BinderSlots } from "@/lib/binders";
import { saveBinder } from "../actions";
import CardPicker from "./CardPicker";

// What's being moved: a card from the picker, or the card in a pocket.
type Held = { card: BinderCard } | { from: number };

export default function BinderEditor({
  binder,
  masterSets,
  ownedIds,
}: {
  binder: Binder;
  masterSets: { id: string; name: string }[];
  ownedIds: string[];
}) {
  const { cols } = BINDER_LAYOUTS[binder.pockets];
  const [slots, setSlots] = useState<BinderSlots>(binder.slots);
  const [pages, setPages] = useState(binder.pages);
  const [page, setPage] = useState(0);
  // Tap-to-place, for phones (drag and drop doesn't work by touch): tap a
  // card or a filled pocket to pick it up, then tap where it goes.
  const [held, setHeld] = useState<Held | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const owned = new Set(ownedIds);

  // Saves shortly after the last change.
  function commit(nextSlots: BinderSlots, nextPages = pages) {
    setSlots(nextSlots);
    setPages(nextPages);
    setStatus("Saving…");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const result = await saveBinder(binder.id, nextPages, nextSlots);
      setStatus("error" in result ? result.error : "Saved");
    }, 600);
  }

  function place(what: Held, to: number) {
    const next = { ...slots };
    if ("card" in what) {
      next[to] = what.card;
    } else {
      if (what.from === to) return setHeld(null);
      // Moving onto a filled pocket swaps the two.
      const moving = slots[what.from];
      if (slots[to]) next[what.from] = slots[to];
      else delete next[what.from];
      next[to] = moving;
    }
    setHeld(null);
    commit(next);
  }

  function remove(position: number) {
    const next = { ...slots };
    delete next[position];
    setHeld(null);
    commit(next);
  }

  function removeLastPage() {
    const first = (pages - 1) * binder.pockets;
    const next = Object.fromEntries(Object.entries(slots).filter(([i]) => Number(i) < first));
    setPage(Math.min(page, pages - 2));
    commit(next, pages - 1);
  }

  // The card being dragged; kept in a ref so dragging doesn't re-render.
  const dragged = useRef<Held | null>(null);
  const start = page * binder.pockets;
  const lastPageHasCards = Object.keys(slots).some((i) => Number(i) >= (pages - 1) * binder.pockets);
  const pageButton = "flex items-center justify-center bg-panel-2 border border-border rounded-lg p-1.5 disabled:opacity-40";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <button aria-label="Previous page" onClick={() => setPage(page - 1)} disabled={page === 0} className={pageButton}>
          <ChevronLeft size={16} />
        </button>
        <span>
          Page {page + 1} of {pages}
        </span>
        <button aria-label="Next page" onClick={() => setPage(page + 1)} disabled={page >= pages - 1} className={pageButton}>
          <ChevronRight size={16} />
        </button>
      </div>

      <div
        className="grid gap-2 bg-panel border border-border rounded-2xl p-3 mx-auto w-full"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, maxWidth: cols * 150 }}
      >
        {Array.from({ length: binder.pockets }, (_, n) => {
          const position = start + n;
          const card = slots[position];
          const lifted = held && "from" in held && held.from === position;
          return (
            <div key={position} className="relative group">
              <button
                draggable={Boolean(card)}
                onDragStart={() => (dragged.current = { from: position })}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged.current) place(dragged.current, position);
                  dragged.current = null;
                }}
                onClick={() => (held ? place(held, position) : card && setHeld({ from: position }))}
                aria-label={card ? `${card.name}, pocket ${n + 1}` : `Empty pocket ${n + 1}`}
                className={`block w-full aspect-[5/7] rounded-lg overflow-hidden border ${
                  card ? "border-transparent" : "border-dashed border-border"
                } ${lifted ? "ring-2 ring-ink" : ""}`}
              >
                {card ? (
                  card.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={card.image}
                      alt={card.name}
                      draggable={false}
                      className={`w-full h-full object-cover ${owned.has(card.id) ? "" : "opacity-40 grayscale"}`}
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center p-1 text-[10px] text-muted text-center">
                      {card.name}
                    </span>
                  )
                ) : (
                  <span className="text-[10px] text-muted">{n + 1}</span>
                )}
              </button>
              {card && (
                <button
                  onClick={() => remove(position)}
                  aria-label={`Remove ${card.name}`}
                  className={`absolute top-1 right-1 bg-black/70 rounded-full p-1 ${
                    lifted ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                  }`}
                >
                  <X size={12} className="text-white" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 text-xs">
        <button
          onClick={() => {
            commit(slots, pages + 1);
            setPage(pages);
          }}
          disabled={pages >= MAX_PAGES}
          className="font-semibold text-teal disabled:opacity-40"
        >
          + Add page
        </button>
        <span className="text-muted">{status}</span>
        <button
          onClick={removeLastPage}
          disabled={pages === 1 || lastPageHasCards}
          title={lastPageHasCards ? "Empty the last page to remove it" : undefined}
          className="font-semibold text-muted disabled:opacity-40"
        >
          Remove last page
        </button>
      </div>
      <p className="text-[11px] text-muted">
        Drag a card into a pocket, or tap it and then tap the pocket. Faded cards aren&apos;t in your collection yet.
      </p>

      <CardPicker
        masterSets={masterSets}
        selectedId={held && "card" in held ? held.card.id : null}
        onPick={(card) => setHeld({ card })}
        onDragStart={(card) => (dragged.current = { card })}
      />
    </div>
  );
}
