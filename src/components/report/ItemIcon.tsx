import { ITEM_ICON_SHEET, ITEM_ICON_SIZE, itemIconPosition } from "@/lib/data/item-icons";
import { sameOriginSprite } from "@/lib/utils/print-images";

/** The icon of an item, cut from one sheet for all items. Nothing for an unknown item: its name stands beside it. */
export function ItemIcon({ item }: { item: string }) {
  const at = itemIconPosition(item);
  if (!at) return null;
  return (
    <img
      src={sameOriginSprite(ITEM_ICON_SHEET)}
      alt=""
      width={ITEM_ICON_SIZE}
      height={ITEM_ICON_SIZE}
      className="inline-block h-6 w-6 flex-shrink-0 object-none"
      style={{ objectPosition: `-${at.x}px -${at.y}px` }}
    />
  );
}
