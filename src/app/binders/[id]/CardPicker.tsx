"use client";

import { useRef, useState } from "react";
import { Search } from "lucide-react";
import type { BinderCard } from "@/lib/binders";

export default function CardPicker({
  masterSets,
  selectedId,
  onPick,
  onDragStart,
}: {
  masterSets: { id: string; name: string }[];
  selectedId: string | null;
  onPick: (card: BinderCard) => void;
  onDragStart: (card: BinderCard) => void;
}) {
  const [source, setSource] = useState("search");
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState<BinderCard[]>([]);
  const [message, setMessage] = useState<string | null>("Type a card name to search.");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Only the newest search may show its results.
  const newest = useRef(0);

  function load(nextSource: string, nextQuery: string) {
    clearTimeout(timer.current);
    const ticket = ++newest.current;
    if (nextSource === "search" && nextQuery.trim().length < 2) {
      setCards([]);
      setMessage("Type a card name to search.");
      return;
    }
    setMessage("Loading…");
    timer.current = setTimeout(async () => {
      const res = await fetch(`/api/binder-cards?${new URLSearchParams({ source: nextSource, q: nextQuery })}`).catch(
        () => null
      );
      const json = await res?.json().catch(() => null);
      if (ticket !== newest.current) return;
      setCards(json?.cards ?? []);
      setMessage(!res?.ok ? (json?.error ?? "Couldn't load cards.") : json.cards.length ? null : "No cards found.");
    }, 300);
  }

  return (
    <div className="bg-panel border border-border rounded-2xl p-3 flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            load(e.target.value, query);
          }}
          className="bg-panel-2 border border-border rounded-lg px-3 py-2 text-sm text-ink"
        >
          <option value="search">All cards</option>
          <option value="collection">My collection</option>
          {masterSets.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              load(source, e.target.value);
            }}
            placeholder="Search by name, or name and number…"
            className="w-full bg-panel-2 border border-border rounded-full pl-9 pr-4 py-2 text-sm text-ink placeholder:text-muted"
          />
        </div>
      </div>
      {message && <p className="text-xs text-muted">{message}</p>}
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-96 overflow-y-auto">
        {cards.map((card) => (
          <button
            key={card.id}
            draggable
            onDragStart={() => onDragStart(card)}
            onClick={() => onPick(card)}
            title={`${card.name} · ${card.set}`}
            className={`rounded-md overflow-hidden text-left ${selectedId === card.id ? "ring-2 ring-ink" : ""}`}
          >
            {card.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.image} alt={card.name} loading="lazy" draggable={false} className="w-full aspect-[5/7] object-cover" />
            ) : (
              <span className="flex aspect-[5/7] items-center justify-center bg-panel-2 p-1 text-[10px] text-muted text-center">
                {card.name}
              </span>
            )}
            <span className="block text-[10px] text-muted truncate">{card.set}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
