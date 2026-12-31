import { ITEM_ICON_SHEET } from "@/lib/data/item-icons";
import { ItemSheetIcon } from "@/components/ui/ItemSheetIcon";
import { useIsPrintMode } from "@/components/ui/print-context";
import { sameOriginSprite } from "@/lib/utils/print-images";

/**
 * The icon of an item, cut from one sheet for all items. Nothing for an unknown item: its name stands beside it.
 * On paper and in saved pictures (`proxied`) the sheet comes from our own origin, on screen from Showdown.
 */
export function ItemIcon({ item, proxied = false }: { item: string; proxied?: boolean }) {
  const isPrint = useIsPrintMode();
  return <ItemSheetIcon item={item} sheet={isPrint || proxied ? sameOriginSprite(ITEM_ICON_SHEET) : ITEM_ICON_SHEET} />;
}
