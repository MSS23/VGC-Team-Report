import { cn } from "@/lib/utils/cn";
import { typeField } from "@/lib/utils/type-colors";

interface TypeLaneFieldProps {
  types: readonly string[];
  /** The first and the last lane of a row fill the corner at the edge. */
  first: boolean;
  last: boolean;
  /** Height of the slanted band behind the art, a Tailwind height class. */
  bandClassName: string;
}

/** The leaning colour field behind one Pokémon in a row. It is 16 px wider than its place: the lean. */
export function TypeLaneField({ types, first, last, bandClassName }: TypeLaneFieldProps) {
  const field = typeField(types);
  return (
    <div aria-hidden="true" className="absolute inset-y-0 -right-4 left-0" style={{ backgroundColor: field.ground, clipPath: `polygon(${first ? 0 : 16}px 0, 100% 0, ${last ? "100%" : "calc(100% - 16px)"} 100%, 0 100%)` }}>
      <div className={cn("absolute inset-x-0 top-0", bandClassName)} style={{ backgroundColor: field.seam, clipPath: "polygon(0 0, 100% 0, 100% 60%, 0 100%)" }} />
    </div>
  );
}
