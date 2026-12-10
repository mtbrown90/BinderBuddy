"use client";

import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { compareCardNumbers, matchesCardQuery } from "@/lib/cardMatch";
import type { CardMarket, CardPrinting, SealedMarket, SealedProduct } from "@/lib/marketData";
import PriceChart from "./PriceChart";

type SetOption = { id: string; name: string };
// setName is only sent for master set cards, which span many sets.
type CardOption = { id: string; name: string; number: string; setName?: string };
type Kind = "" | "cards" | "sealed";

// Marks a master set in the set dropdown, whose other values are set ids.
const MASTER = "master:";

const selectClass = "w-full bg-panel-2 border border-border rounded-lg px-3 py-2 text-sm text-ink disabled:opacity-50";
const money = (n: number | null) => (n == null ? "—" : `$${n.toFixed(2)}`);

async function market<T>(params: Record<string, string>): Promise<T> {
  const res = await fetch(`/api/market?${new URLSearchParams(params)}`);
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error ?? "Something went wrong.");
  return json as T;
}

export default function MarketBrowser({ sets, masterSets }: { sets: SetOption[]; masterSets: SetOption[] }) {
  const [setId, setSetId] = useState("");
  const [kind, setKind] = useState<Kind>("");
  const [cards, setCards] = useState<CardOption[]>([]);
  const [products, setProducts] = useState<SealedProduct[]>([]);
  const [query, setQuery] = useState("");
  const [itemId, setItemId] = useState("");
  const [printings, setPrintings] = useState<CardPrinting[]>([]);
  const [card, setCard] = useState<CardMarket | null>(null);
  const [sealed, setSealed] = useState<SealedMarket | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the newest request may write state, so a slow earlier lookup can't
  // overwrite what the user has since picked.
  const latest = useRef(0);

  async function load(work: (current: () => boolean) => Promise<void>) {
    const ticket = ++latest.current;
    const current = () => latest.current === ticket;
    setError(null);
    setLoading(true);
    try {
      await work(current);
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      if (current()) setLoading(false);
    }
  }

  function clearResult() {
    latest.current++;
    setItemId("");
    setPrintings([]);
    setCard(null);
    setSealed(null);
    setError(null);
    setLoading(false);
  }

  function pickType(nextSetId: string, chosenKind: Kind) {
    // A master set is a checklist of cards, so there's nothing sealed in it.
    const isMaster = nextSetId.startsWith(MASTER);
    const nextKind: Kind = isMaster ? "cards" : chosenKind;
    setSetId(nextSetId);
    setKind(nextKind);
    setCards([]);
    setProducts([]);
    setQuery("");
    clearResult();
    const set = sets.find((s) => s.id === nextSetId);
    if (isMaster) {
      load(async (current) => {
        const { cards } = await market<{ cards: CardOption[] }>({
          action: "masterCards",
          id: nextSetId.slice(MASTER.length),
        });
        if (!current()) return;
        setCards(
          [...cards].sort((a, b) => a.name.localeCompare(b.name) || compareCardNumbers(a.number, b.number))
        );
        if (cards.length === 0) setError("This master set has no cards yet.");
      });
      return;
    }
    if (!set || !nextKind) return;

    load(async (current) => {
      if (nextKind === "cards") {
        const { cards } = await market<{ cards: CardOption[] }>({ action: "cards", setId: set.id });
        if (current()) setCards([...cards].sort((a, b) => compareCardNumbers(a.number, b.number)));
      } else {
        const { products } = await market<{ products: SealedProduct[] }>({ action: "sealedList", set: set.name });
        if (!current()) return;
        setProducts(products);
        if (products.length === 0) setError("No sealed products found for this set.");
      }
    });
  }

  function pickCard(id: string) {
    clearResult();
    setItemId(id);
    const chosen = cards.find((c) => c.id === id);
    if (!chosen) return;
    const setName = chosen.setName ?? sets.find((s) => s.id === setId)?.name;

    load(async (current) => {
      if (!setName || !chosen.number) {
        throw new Error("This card needs a set name and card number to look up its price.");
      }
      const { printings } = await market<{ printings: CardPrinting[] }>({
        action: "printings",
        set: setName,
        name: chosen.name,
        number: chosen.number,
      });
      if (!current()) return;
      if (printings.length === 0) throw new Error("No price data for this card yet.");
      setPrintings(printings);
      const { card } = await market<{ card: CardMarket | null }>({ action: "card", id: printings[0].tcgPlayerId });
      if (current()) setCard(card);
    });
  }

  function pickPrinting(tcgPlayerId: string) {
    setCard(null);
    load(async (current) => {
      const { card } = await market<{ card: CardMarket | null }>({ action: "card", id: tcgPlayerId });
      if (current()) setCard(card);
    });
  }

  function pickSealed(id: string) {
    clearResult();
    setItemId(id);
    if (!id) return;
    load(async (current) => {
      const { product } = await market<{ product: SealedMarket | null }>({ action: "sealed", id });
      if (current()) setSealed(product);
    });
  }

  const matches = cards.filter((c) => matchesCardQuery(c.name, c.number, query, c.setName));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-xs text-muted">
          Set
          <select value={setId} onChange={(e) => pickType(e.target.value, kind)} className={selectClass}>
            <option value="">Choose a set…</option>
            {masterSets.length > 0 && (
              <optgroup label="Your master sets">
                {masterSets.map((s) => (
                  <option key={s.id} value={MASTER + s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Official sets">
              {sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted">
          Sealed or cards
          <select
            value={kind}
            disabled={!setId}
            onChange={(e) => pickType(setId, e.target.value as Kind)}
            className={selectClass}
          >
            <option value="">Choose…</option>
            <option value="cards">Cards</option>
            <option value="sealed" disabled={setId.startsWith(MASTER)}>
              Sealed
            </option>
          </select>
        </label>
      </div>

      {kind === "sealed" && (
        <label className="flex flex-col gap-1.5 text-xs text-muted">
          Product
          <select
            value={itemId}
            disabled={products.length === 0}
            onChange={(e) => pickSealed(e.target.value)}
            className={selectClass}
          >
            <option value="">{products.length ? "Choose a product…" : "—"}</option>
            {products.map((p) => (
              <option key={p.tcgPlayerId} value={p.tcgPlayerId}>
                {p.name} ({money(p.price)})
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "cards" && (
        <>
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={setId.startsWith(MASTER) ? "Search by name, set, or card number…" : "Search by name or card number…"}
              className="w-full bg-panel-2 border border-border rounded-full pl-9 pr-4 py-2 text-sm text-ink placeholder:text-muted"
            />
          </div>
          <label className="flex flex-col gap-1.5 text-xs text-muted">
            Card {cards.length > 0 && `(${matches.length} of ${cards.length})`}
            <select
              value={itemId}
              disabled={matches.length === 0}
              onChange={(e) => pickCard(e.target.value)}
              className={selectClass}
            >
              <option value="">{matches.length ? "Choose a card…" : "—"}</option>
              {matches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.setName === undefined ? `#${c.number} · ${c.name}` : `${c.name} · ${c.setName} #${c.number}`}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {printings.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {printings.map((p) => (
            <button
              key={p.tcgPlayerId}
              onClick={() => pickPrinting(p.tcgPlayerId)}
              className="text-xs bg-panel-2 border border-border rounded-full px-3 py-1.5 text-ink"
            >
              {p.name}
            </button>
          ))}
        </div>
      )}

      {loading && <p className="text-sm text-muted">Loading…</p>}
      {error && <p className="text-sm text-bad">{error}</p>}

      {card && (
        <div className="bg-panel border border-border rounded-2xl p-4 flex flex-col gap-4">
          <Header
            imageUrl={card.imageUrl}
            title={card.name}
            subtitle={[card.setName, card.cardNumber && `#${card.cardNumber}`].filter(Boolean).join(" · ")}
            price={card.market}
            priceLabel="Ungraded market price"
          />
          <PriceChart history={card.history} label="Ungraded, Near Mint" />
          <div>
            <h2 className="font-semibold text-sm mb-2">Raw</h2>
            {card.raw.length === 0 ? (
              <p className="text-xs text-muted">No condition prices yet.</p>
            ) : (
              <Table
                head={["Printing", "Condition", "Price"]}
                rows={card.raw.map((r) => [r.printing, r.condition, money(r.price)])}
              />
            )}
          </div>
          <div>
            <h2 className="font-semibold text-sm mb-2">Graded</h2>
            {card.graded.length === 0 ? (
              <p className="text-xs text-muted">No recent graded sales.</p>
            ) : (
              <Table
                head={["Grade", "Price", "Sales", "Last sale"]}
                rows={card.graded.map((g) => [
                  `${g.company} ${g.grade}`,
                  money(g.price),
                  String(g.sales),
                  g.lastSale ? new Date(g.lastSale).toLocaleDateString() : "—",
                ])}
              />
            )}
          </div>
        </div>
      )}

      {sealed && (
        <div className="bg-panel border border-border rounded-2xl p-4 flex flex-col gap-4">
          <Header
            imageUrl={sealed.imageUrl}
            title={sealed.name}
            subtitle={sealed.setName}
            price={sealed.price}
            priceLabel="Sealed market price"
          />
          <PriceChart history={sealed.history} label="Sealed" />
        </div>
      )}
    </div>
  );
}

function Header({
  imageUrl,
  title,
  subtitle,
  price,
  priceLabel,
}: {
  imageUrl: string | null;
  title: string;
  subtitle: string;
  price: number | null;
  priceLabel: string;
}) {
  return (
    <div className="flex gap-4 items-center">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={title} className="h-32 w-24 object-contain shrink-0" />
      )}
      <div className="min-w-0">
        <div className="font-semibold">{title}</div>
        <div className="text-xs text-muted">{subtitle}</div>
        <div className="text-2xl font-bold mt-2">{money(price)}</div>
        <div className="text-[11px] text-muted">{priceLabel}</div>
      </div>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-muted text-left">
            {head.map((h) => (
              <th key={h} className="font-medium py-1 pr-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border">
              {row.map((cell, j) => (
                <td key={j} className="py-1.5 pr-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
