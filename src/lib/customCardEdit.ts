import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySupabaseClient = SupabaseClient<any, any, any>;

export type CustomCardFields = {
  card_name: string;
  set_name: string | null;
  card_number: string | null;
  set_printed_total: number | null;
  image_url: string | null;
  market_price: number | null;
  variation_type: string;
};

// Reads the shared edit form's fields (same input names as the "add a card
// the API is missing" form). An empty price/printed total clears the value.
export function parseCustomCardFields(formData: FormData): CustomCardFields | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Card name is required." };

  const priceRaw = String(formData.get("marketPrice") ?? "").trim();
  const price = priceRaw ? Number(priceRaw) : null;
  if (price != null && (Number.isNaN(price) || price < 0)) return { error: "Market price must be a number." };

  const totalRaw = String(formData.get("setPrintedTotal") ?? "").trim();
  const total = totalRaw ? Number(totalRaw) : null;
  if (total != null && (!Number.isInteger(total) || total < 1)) return { error: "Printed total must be a whole number." };

  return {
    card_name: name,
    set_name: String(formData.get("setName") ?? "").trim() || null,
    card_number: String(formData.get("cardNumber") ?? "").trim() || null,
    set_printed_total: total,
    image_url: String(formData.get("imageUrl") ?? "").trim() || null,
    market_price: price,
    variation_type: String(formData.get("variationType") ?? "").trim() || "Normal",
  };
}

// Pushes a corrected custom card out to every copy of it: each checklist
// row (a catalog card can sit in many users' master sets) and every
// collection entry for it, so a fixed typo doesn't linger anywhere. Needs
// the service-role client since it reaches other users' rows. Collection
// entries keep their own market_price — that's a per-entry value snapshot,
// not part of the card's identity. Returns an error message, or null.
export async function propagateCardEdit(
  admin: AnySupabaseClient,
  externalCardId: string,
  oldVariation: string,
  fields: CustomCardFields
): Promise<string | null> {
  const { error: checklistError } = await admin
    .from("master_set_cards")
    .update({ ...fields, image_url_large: fields.image_url })
    .eq("external_card_id", externalCardId)
    .eq("variation_type", oldVariation);
  if (checklistError) return "Couldn't save — that variation may already exist for this card.";

  const { error: ownedError } = await admin
    .from("collection_entries")
    .update({
      variation_type: fields.variation_type,
      card_name: fields.card_name,
      set_name: fields.set_name,
      card_number: fields.card_number,
      set_printed_total: fields.set_printed_total,
      image_url: fields.image_url,
    })
    .eq("external_card_id", externalCardId)
    .eq("variation_type", oldVariation);
  if (ownedError) return ownedError.message;

  return null;
}
