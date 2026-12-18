"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { autoPopulatePriceCents } from "@/lib/pricing";
import type { MasterSet } from "@/types";
import MasterSetSelect, { NEW_MASTER_SET_VALUE } from "./MasterSetSelect";
import { resolveMasterSetId } from "./resolveMasterSetId";
import { checkSearch } from "./actions";

export default function PokemonAutoPopulateForm({
  masterSets,
  member,
}: {
  masterSets: MasterSet[];
  member: boolean;
}) {
  const [masterSetId, setMasterSetId] = useState(masterSets[0]?.id ?? NEW_MASTER_SET_VALUE);
  const [newMasterSetName, setNewMasterSetName] = useState("");
  const [names, setNames] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queryNames = useMemo(
    () =>
      names
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean),
    [names]
  );
  const priceCents = autoPopulatePriceCents(Math.max(1, queryNames.length));
  const price = (priceCents / 100).toFixed(2);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (queryNames.length === 0) {
      setError("Enter a Pokémon name or keyword");
      return;
    }

    setPending(true);
    setError(null);

    const problem = await checkSearch(queryNames);
    if (problem) {
      setError(problem);
      setPending(false);
      return;
    }

    const target = await resolveMasterSetId(masterSetId, newMasterSetName);
    if ("error" in target) {
      setError(target.error);
      setPending(false);
      return;
    }

    try {
      const res = await fetch("/api/stripe/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masterSetId: target.id, queryNames }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error ?? "Couldn't start checkout");
        setPending(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Couldn't start checkout");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <MasterSetSelect
        masterSets={masterSets}
        value={masterSetId}
        onChange={setMasterSetId}
        newName={newMasterSetName}
        onNewNameChange={setNewMasterSetName}
      />
      <label className="flex flex-col gap-1.5 text-xs text-muted">
        Pokémon name(s) or keyword
        <input
          value={names}
          onChange={(e) => setNames(e.target.value)}
          placeholder="e.g. Piplup, Tag Team, or Shiny Charizard"
          className="bg-panel-2 border border-border rounded-lg px-3 py-2 text-ink text-sm"
        />
      </label>
      <p className="text-[11px] text-muted -mt-1">
        Keywords like Tag Team, Shiny, Gold Star, Mega or Illustration Rare work too. Separate searches
        with commas.{!member && " 1: $2.99 · 2: $4.99 · 3: $5.99 · each one after that: +$1.00."}
      </p>
      {error && <p className="text-bad text-sm">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-1.5 brand-gradient text-[#0b0c14] font-bold rounded-lg py-2.5 disabled:opacity-60"
      >
        <Sparkles size={15} /> {member
          ? pending
            ? "Adding cards…"
            : "Auto-populate · Free for Members"
          : pending
            ? "Starting checkout…"
            : `Pay $${price} & auto-populate`}
      </button>
    </form>
  );
}
