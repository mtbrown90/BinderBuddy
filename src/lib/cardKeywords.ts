// Words collectors search by that mostly aren't printed in card names, turned
// into pokemontcg.io queries. Anything else is searched as a card name.

const rarity = (...names: string[]) => names.map((n) => `!rarity:"${n}"`).join(" OR ");
// The "!" means an exact value: without it "Star" also matches "Prism Star".
const subtype = (name: string) => `!subtypes:"${name}"`;

// Every Pokémon printed in shiny colours: the shiny rarities, the Radiant,
// Gold Star and Shining cards, and both older Shiny Vaults (which also hold
// full-art trainers, so those are limited to Pokémon).
const SHINY = [
  rarity("Shiny Rare", "Rare Shiny", "Rare Shiny GX", "Shiny Ultra Rare", "Rare Shining", "Radiant Rare"),
  subtype("Radiant"),
  subtype("Star"),
  "(name:shining supertype:pokemon)",
  "(set.id:sma supertype:pokemon)",
  "(set.id:swsh45sv supertype:pokemon)",
].join(" OR ");

const KEYWORDS: Record<string, string> = {
  "tag team": subtype("TAG TEAM"),
  shiny: SHINY,
  "gold star": subtype("Star"),
  mega: `${subtype("MEGA")} OR name:mega`,
  tera: subtype("Tera"),
  ancient: subtype("Ancient"),
  future: subtype("Future"),
  "ace spec": subtype("ACE SPEC"),
  "ultra beast": subtype("Ultra Beast"),
  // The search index spells the ◇ in these names out; the category finds none.
  "prism star": 'name:"*Prism Star*"',
  "single strike": subtype("Single Strike"),
  "rapid strike": subtype("Rapid Strike"),
  "fusion strike": subtype("Fusion Strike"),
  "illustration rare": rarity("Illustration Rare"),
  "special illustration rare": rarity("Special Illustration Rare"),
  "trainer gallery": `${rarity("Trainer Gallery Rare Holo")} OR number:TG*`,
  "rainbow rare": rarity("Rare Rainbow"),
  "amazing rare": rarity("Amazing Rare"),
};

const ALIASES: Record<string, string> = { "tag-team": "tag team", tagteam: "tag team", shinies: "shiny" };

// Words that add nothing next to a keyword ("all shiny Pokémon cards").
const FILLER = new Set(["all", "pokemon", "pokémon", "card", "cards"]);

// Longest first, so "special illustration rare" wins over "illustration rare".
const PHRASES = [...Object.keys(KEYWORDS), ...Object.keys(ALIASES)].sort((a, b) => b.length - a.length);

// The query for a search containing a keyword, optionally narrowed by a name
// ("shiny Charizard", "tag team Pikachu"); null for an ordinary name search.
export function keywordQuery(search: string): string | null {
  const text = ` ${search.trim().toLowerCase().replace(/\s+/g, " ")} `;
  const phrase = PHRASES.find((p) => text.includes(` ${p} `));
  if (!phrase) return null;

  const clause = `(${KEYWORDS[ALIASES[phrase] ?? phrase]})`;
  const name = text
    .replace(` ${phrase} `, " ")
    .split(" ")
    .filter((word) => word && !FILLER.has(word))
    .join(" ");
  return name ? `${clause} name:"${name.replace(/"/g, '\\"')}"` : clause;
}
