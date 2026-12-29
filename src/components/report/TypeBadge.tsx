import type { TeraType } from "@/lib/types/pokemon";
import { cn } from "@/lib/utils/cn";
import { TYPE_COLORS } from "@/lib/utils/type-colors";

interface TypeBadgeProps {
  // Accepts Stellar so Tera badges render it; chart/defensive callers pass a
  // plain PokemonType, which is a subset of TeraType.
  type: TeraType;
  className?: string;
}

/** The type colour is a tint and a border, as on the move pills. The name stays ink, so it passes 4.5 : 1 on every type. */
export function TypeBadge({ type, className }: TypeBadgeProps) {
  // `type` can come from generated data (`dex-subset.json` ships MissingNo. as
  // "Bird"). An unknown name gets a neutral badge instead of a crash.
  const color = TYPE_COLORS[type]?.bg ?? "#4B5563";

  return (
    <span
      className={cn("inline-flex items-center rounded-lg border px-2 py-1 text-xs font-semibold leading-none", className)}
      style={{ backgroundColor: `${color}26`, borderColor: `${color}80`, color: "var(--text-primary)" }}
    >
      {type}
    </span>
  );
}
