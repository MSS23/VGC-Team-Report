import { ITEM_ICON_SHEET, ITEM_ICON_SIZE, itemIconPosition } from "@/lib/data/item-icons";

/** An item icon cut from the sheet. No hooks, so a server component can use it. In a report use `ItemIcon`. */
export function ItemSheetIcon({ item, sheet = ITEM_ICON_SHEET }: { item: string; sheet?: string }) {
  const at = itemIconPosition(item);
  if (!at) return null;
  return (
    <span className="relative inline-block flex-shrink-0 overflow-hidden" style={{ width: ITEM_ICON_SIZE, height: ITEM_ICON_SIZE }}>
      {/* Moved, not cut with `object-position`: html2canvas does not draw that. `!`: print caps the width of pictures. */}
      <img
        src={sheet}
        alt=""
        className="absolute max-w-none!"
        style={{ left: -at.x, top: -at.y }}
      />
    </span>
  );
}
