import { ITEM_ICON_SHEET, ITEM_ICON_SIZE, itemIconPosition } from "@/lib/data/item-icons";
import { useIsPrintMode } from "@/components/ui/print-context";
import { sameOriginSprite } from "@/lib/utils/print-images";

/**
 * The icon of an item, cut from one sheet for all items. Nothing for an unknown item: its name stands beside it.
 * On paper and in saved pictures (`proxied`) the sheet comes from our own origin, on screen from Showdown.
 */
export function ItemIcon({ item, proxied = false }: { item: string; proxied?: boolean }) {
  const isPrint = useIsPrintMode();
  const at = itemIconPosition(item);
  if (!at) return null;
  return (
    <span className="relative inline-block flex-shrink-0 overflow-hidden" style={{ width: ITEM_ICON_SIZE, height: ITEM_ICON_SIZE }}>
      {/* Moved, not cut with `object-position`: html2canvas does not draw that. `!`: print caps the width of pictures. */}
      <img
        src={isPrint || proxied ? sameOriginSprite(ITEM_ICON_SHEET) : ITEM_ICON_SHEET}
        alt=""
        className="absolute max-w-none!"
        style={{ left: -at.x, top: -at.y }}
      />
    </span>
  );
}
