"use client";

import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { compareCardNumbers, matchesCardQuery } from "@/lib/cardMatch";
import type { CatalogSetOption, MarketCard, MarketSealed, PriceSeries, SealedProduct, SetValue } from "@/lib/catalog";
import type { GradedPrice } from "@/lib/marketData";
import PriceChart from "./PriceChart";

type MasterSetOption = { id: string; name: string };
// setName is only sent for master set cards, which span many sets.
type CardOption = {
  id: string;
  name: string;
  number: string;
  setName?: string;
  isVariant?: boolean;
  // Master set cards only: whether any printing is owned, or still missing.
  hasOwned?: boolean;
  hasMissing?: boolean;
};
type Show = "all" | "owned" | "unowned";
const SHOW: { value: Show; label: string }[] = [
  { value: "all", label: "All" },
  { value: "owned", label: "Owned only" },
  { value: "unowned", label: "Unowned only" },
];
type Kind = "" | "cards" | "sealed";

// Marks a master set in the set dropdown, whose other values are set ids.
const MASTER = "master:";

const selectClass = "w-full bg-panel-2 border border-border rounded-lg px-3 py-2 text-sm text-ink disabled:opacity-50";
const money = (n: number | null | undefined) => (n == null ? "—" : `$${n.toFixed(2)}`);
const latest = (s: PriceSeries | undefined) => s?.points[s.points.length - 1]?.price ?? null;

async function market<T>(params: Record<string, string>): Promise<T> {
  const res = await fetch(`/api/market?${new URLSearchParams(params)}`);
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error ?? "Something went wrong.");
  return json as T;
}

export default function MarketBrowser({
  sets,
  masterSets,
}: {
  sets: CatalogSetOption[];
  masterSets: MasterSetOption[];
}) {
  const [setId, setSetId] = useState("");
  const [kind, setKind] = useState<Kind>("");
  const [cards, setCards] = useState<CardOption[]>([]);
  const [products, setProducts] = useState<SealedProduct[]>([]);
  const [query, setQuery] = useState("");
  const [hideVariants, setHideVariants] = useState(false);
  const [show, setShow] = useState<Show>("all");
  const [setValue, setSetValue] = useState<SetValue | null>(null);
  const [itemId, setItemId] = useState("");
  const [card, setCard] = useState<(MarketCard & { id: string }) | null>(null);
  const [sealed, setSealed] = useState<MarketSealed | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the newest request may write state, so a slow earlier lookup can't
  // overwrite what the user has since picked.
  const newest = useRef(0);

  async function load(work: (current: () => boolean) => Promise<void>) {
    const ticket = ++newest.current;
    const current = () => newest.current === ticket;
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
    newest.current++;
    setItemId("");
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
    setSetValue(null);
    setQuery("");
    clearResult();
    if (!nextSetId || !nextKind) return;

    load(async (current) => {
      if (nextKind === "sealed") {
        const { products } = await market<{ products: SealedProduct[] }>({ action: "sealedList", setId: nextSetId });
        if (!current()) return;
        setProducts(products);
        if (products.length === 0) setError("No sealed products found for this set.");
        return;
      }
      // A master set opens on its total value.
      const valueLoaded = isMaster ? loadValue(nextSetId, show, current) : null;
      const { cards } = await market<{ cards: CardOption[] }>(
        isMaster ? { action: "masterCards", id: nextSetId.slice(MASTER.length) } : { action: "cards", setId: nextSetId }
      );
      if (!current()) return;
      setCards(
        [...cards].sort((a, b) =>
          isMaster
            ? a.name.localeCompare(b.name) || compareCardNumbers(a.number, b.number)
            : compareCardNumbers(a.number, b.number) || a.name.localeCompare(b.name)
        )
      );
      if (cards.length === 0) setError("No cards found here.");
      await valueLoaded;
    });
  }

  async function loadValue(master: string, which: Show, current: () => boolean) {
    const { value } = await market<{ value: SetValue }>({
      action: "masterValue",
      id: master.slice(MASTER.length),
      show: which,
    });
    if (current()) setSetValue(value);
  }

  function pickShow(which: Show) {
    setShow(which);
    setSetValue(null);
    clearResult();
    load((current) => loadValue(setId, which, current));
  }

  function pickCard(id: string) {
    clearResult();
    setItemId(id);
    // Back to the whole set.
    if (!id) {
      if (setId.startsWith(MASTER) && !setValue) load((current) => loadValue(setId, show, current));
      return;
    }
    load(async (current) => {
      const { card } = await market<{ card: MarketCard | null }>({ action: "card", id });
      if (!current()) return;
      if (!card) throw new Error("This card isn't in the price catalog yet.");
      setCard({ ...card, id });
    });
  }

  function pickSealed(id: string) {
    clearResult();
    setItemId(id);
    if (!id) return;
    load(async (current) => {
      const { product } = await market<{ product: MarketSealed | null }>({ action: "sealed", id });
      if (current()) setSealed(product);
    });
  }

  const isMaster = setId.startsWith(MASTER);
  const matches = cards.filter(
    (c) =>
      !(hideVariants && c.isVariant) &&
      !(isMaster && show === "owned" && !c.hasOwned) &&
      !(isMaster && show === "unowned" && !c.hasMissing) &&
      matchesCardQuery(c.name, c.number, query, c.setName)
  );
  const officialSets = sets.filter((s) => !s.isExtra);
  const extraSets = sets.filter((s) => s.isExtra);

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
            <optgroup label="Sets">
              {officialSets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Promos & extras">
              {extraSets.map((s) => (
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
              <option key={p.id} value={p.id}>
                {p.name} ({money(p.price)})
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "cards" && (
        <>
          {isMaster && (
            <div className="grid grid-cols-3 gap-2">
              {SHOW.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  // Changing this mid-load would drop the card list.
                  disabled={loading}
                  onClick={() => pickShow(o.value)}
                  className={`rounded-lg py-2 text-xs font-semibold border ${
                    show === o.value ? "bg-panel-2 border-teal text-ink" : "border-border text-muted"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                setId.startsWith(MASTER) ? "Search by name, set, or card number…" : "Search by name or card number…"
              }
              className="w-full bg-panel-2 border border-border rounded-full pl-9 pr-4 py-2 text-sm text-ink placeholder:text-muted"
            />
          </div>
          {cards.some((c) => c.isVariant) && (
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={hideVariants} onChange={(e) => setHideVariants(e.target.checked)} />
              Hide variants (pattern, stamp and holo copies)
            </label>
          )}
          <label className="flex flex-col gap-1.5 text-xs text-muted">
            Card {cards.length > 0 && `(${matches.length} of ${cards.length})`}
            <select
              value={itemId}
              disabled={matches.length === 0 && !isMaster}
              onChange={(e) => pickCard(e.target.value)}
              className={selectClass}
            >
              <option value="">{isMaster ? "Entire set" : matches.length ? "Choose a card…" : "—"}</option>
              {matches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.setName === undefined ? `#${c.number} · ${c.name}` : `${c.name} · ${c.setName} #${c.number}`}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {loading && <p className="text-sm text-muted">Loading…</p>}
      {error && <p className="text-sm text-bad">{error}</p>}

      {card && <CardResult key={card.id} card={card} onPick={pickCard} />}

      {isMaster && !itemId && setValue && (
        <div className="bg-panel border border-border rounded-2xl p-4 flex flex-col gap-4">
          <div>
            <div className="font-semibold">{masterSets.find((s) => MASTER + s.id === setId)?.name}</div>
            <div className="text-xs text-muted">
              {SHOW.find((o) => o.value === show)?.label} · {setValue.printings} printing
              {setValue.printings === 1 ? "" : "s"}
            </div>
            <div className="text-2xl font-bold mt-2">{money(setValue.total)}</div>
            <div className="text-[11px] text-muted">
              Market value of one of each
              {setValue.priced < setValue.printings &&
                `, not counting ${setValue.printings - setValue.priced} with no price history`}
            </div>
          </div>
          <PriceChart history={setValue.history} />
          <p className="text-[11px] text-muted">
            Cards released partway through the chart are counted at their first price before that.
          </p>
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
          <PriceChart history={sealed.series[0]?.points ?? []} />
        </div>
      )}
    </div>
  );
}

// Keyed by card id, so picking another card resets the printing and graded state.
function CardResult({ card, onPick }: { card: MarketCard & { id: string }; onPick: (id: string) => void }) {
  const [printing, setPrinting] = useState(card.series[0]?.label ?? "");
  const [graded, setGraded] = useState<GradedPrice[] | null>(null);
  const [gradedError, setGradedError] = useState<string | null>(null);
  const [gradedLoading, setGradedLoading] = useState(false);
  const series = card.series.find((s) => s.label === printing) ?? card.series[0];

  async function loadGraded() {
    setGradedError(null);
    setGradedLoading(true);
    try {
      setGraded((await market<{ graded: GradedPrice[] }>({ action: "graded", id: card.id })).graded);
    } catch (e) {
      setGradedError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setGradedLoading(false);
    }
  }

  return (
    <div className="bg-panel border border-border rounded-2xl p-4 flex flex-col gap-4">
      <Header
        imageUrl={card.imageUrl}
        title={card.name}
        subtitle={[card.setName, card.number && `#${card.number}`].filter(Boolean).join(" · ")}
        price={latest(series)}
        priceLabel={series ? `${series.label} market price` : "No market price yet"}
      />

      {card.others.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {card.others.map((o) => (
            <button
              key={o.id}
              onClick={() => onPick(o.id)}
              disabled={o.id === card.id}
              className="text-xs bg-panel-2 border border-border rounded-full px-3 py-1.5 text-ink disabled:border-ink"
            >
              {o.name}
            </button>
          ))}
        </div>
      )}

      {series && <PriceChart history={series.points} />}

      <div>
        <h2 className="font-semibold text-sm mb-2">Raw</h2>
        {card.series.length === 0 ? (
          <p className="text-xs text-muted">No market prices yet.</p>
        ) : (
          <Table
            head={["Printing", "Price"]}
            rows={card.series.map((s) => [
              <button
                key={s.label}
                onClick={() => setPrinting(s.label)}
                className={s.label === series?.label ? "font-semibold text-ink" : "text-muted underline"}
              >
                {s.label}
              </button>,
              money(latest(s)),
            ])}
          />
        )}
      </div>

      <div>
        <h2 className="font-semibold text-sm mb-2">Graded</h2>
        {graded === null ? (
          <button
            onClick={loadGraded}
            disabled={gradedLoading}
            className="text-xs bg-panel-2 border border-border rounded-lg px-3 py-2 text-ink disabled:opacity-60"
          >
            {gradedLoading ? "Loading…" : "Load graded prices"}
          </button>
        ) : graded.length === 0 ? (
          <p className="text-xs text-muted">No recent graded sales found.</p>
        ) : (
          <Table
            head={["Grade", "Price", "Sales", "Last sale"]}
            rows={graded.map((g) => [
              `${g.company} ${g.grade}`,
              money(g.price),
              String(g.sales),
              g.lastSale ? new Date(g.lastSale).toLocaleDateString() : "—",
            ])}
          />
        )}
        {gradedError && <p className="text-xs text-bad mt-2">{gradedError}</p>}
      </div>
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

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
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
