import { BINDER_LAYOUTS, isArt, type BinderSlots, type Pockets } from "@/lib/binders";

// A small, read-only picture of one binder page.
export default function BinderPagePreview({ pockets, slots }: { pockets: Pockets; slots: BinderSlots }) {
  const { cols, rows } = BINDER_LAYOUTS[pockets];
  return (
    <div
      className="grid gap-1 bg-panel-2 rounded-lg p-1.5"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        aspectRatio: `${cols * 5} / ${rows * 7}`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {Object.entries(slots).map(([at, item]) => (
        <div
          key={at}
          title={isArt(item) ? "Artwork" : `${item.name} · ${item.set}`}
          className="overflow-hidden rounded-sm bg-panel min-h-0"
          style={{
            gridColumn: `${(Number(at) % cols) + 1} / span ${item.w ?? 1}`,
            gridRow: `${Math.floor(Number(at) / cols) + 1} / span ${item.h ?? 1}`,
          }}
        >
          {item.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.image} alt={item.name} loading="lazy" className="w-full h-full object-cover" />
          )}
        </div>
      ))}
    </div>
  );
}
