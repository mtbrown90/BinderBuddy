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

export type BinderCard = { id: string; name: string; set: string; image: string | null };
// Keyed by pocket position, counted from the first pocket of page 1.
export type BinderSlots = Record<string, BinderCard>;
export type Binder = { id: string; name: string; pockets: Pockets; pages: number; slots: BinderSlots };
