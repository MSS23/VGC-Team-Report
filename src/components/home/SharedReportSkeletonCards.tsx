import { Card } from "@/components/ui/Card";

/** Pokémon card skeleton grid for the shared-report loading state, moved verbatim out of HomePageClient.tsx. */
export function SharedReportSkeletonCards() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <Card key={i} className="flex flex-col p-0 sm:p-0">
          <div className="skeleton h-40 rounded-b-none rounded-t-xl md:h-52" />
          <div className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="skeleton h-9 rounded-lg" />
            ))}
          </div>
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, j) => (
              <div key={j} className="flex items-center gap-2">
                <div className="skeleton h-3 w-8" />
                <div className="skeleton h-2.5 flex-1 rounded-full" />
                <div className="skeleton h-3 w-8" />
              </div>
            ))}
          </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
