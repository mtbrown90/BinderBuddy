// Shared by the browser and the server, so no server-only imports here.

// Columns x rows for each pocket size.
export const BINDER_LAYOUTS = {
  4: { cols: 2, rows: 2 },
  9: { cols: 3, rows: 3 },
  12: { cols: 4, rows: 3 },
  16: { cols: 4, rows: 4 },
} as const;
export type Pockets = keyof typeof BINDER_LAYOUTS;
export const MAX_PAGES = 100;

// A card, or (Michi style) a piece of artwork covering w x h pockets.
export type BinderCard = { id: string; name: string; set: string; image: string | null; w?: number; h?: number };
// Keyed by the top-left pocket position, counted from the first pocket of page 1.
export type BinderSlots = Record<string, BinderCard>;
export type Binder = { id: string; name: string; pockets: Pockets; pages: number; slots: BinderSlots };

export const ART_PREFIX = "art:";
export const isArt = (card: BinderCard) => card.id.startsWith(ART_PREFIX);
export const artImage = (artId: string) => `/api/binder-art/${artId}`;

// Every pocket an item covers if its top-left sits at `position`, or null if
// it would run off that page.
export function cellsOf(position: number, card: BinderCard, pockets: Pockets): number[] | null {
  const { cols, rows } = BINDER_LAYOUTS[pockets];
  const onPage = position % pockets;
  const col = onPage % cols;
  const row = Math.floor(onPage / cols);
  const w = card.w ?? 1;
  const h = card.h ?? 1;
  if (col + w > cols || row + h > rows) return null;
  return Array.from({ length: w * h }, (_, i) => position + (i % w) + Math.floor(i / w) * cols);
}

// Whether `card` can go at `position` without covering anything else.
export function fits(slots: BinderSlots, position: number, card: BinderCard, pockets: Pockets, ignore?: number) {
  const wanted = cellsOf(position, card, pockets);
  if (!wanted) return false;
  return Object.entries(slots).every(([at, other]) => {
    if (Number(at) === ignore) return true;
    const taken = cellsOf(Number(at), other, pockets) ?? [];
    return !taken.some((cell) => wanted.includes(cell));
  });
}
