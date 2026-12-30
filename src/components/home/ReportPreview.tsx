import { Card } from "@/components/ui/Card";
import { FallbackSprite } from "@/components/report/FallbackSprite";

/**
 * Still product shot for the home hero: what a finished report looks like.
 * Real words only on the subject (team name, format, result, one author note,
 * the highlighted speed row); everything else is filler bars. Decorative, so
 * it is hidden from assistive tech, and it has no headings of its own.
 * Built to the Stageshow rules: one window, cropped by a fade at its foot.
 */
const TEAM = ["kangaskhan-mega", "incineroar", "garchomp", "sylveon", "rotom-wash", "whimsicott"] as const;

function Bar({ w, tone = "bg-border" }: { w: string; tone?: string }) {
  return <span className={`block h-[7px] rounded-full ${tone}`} style={{ width: w }} />;
}

export function ReportPreview() {
  return (
    <div aria-hidden="true" className="relative select-none pointer-events-none">
      <div
        className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_24px_48px_-24px_rgba(26,26,46,0.25),0_2px_6px_rgba(26,26,46,0.06)]"
        style={{ maskImage: "linear-gradient(to bottom, black 78%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, black 78%, transparent)" }}
      >
        {/* Window bar */}
        <div className="flex h-[38px] items-center gap-3 border-b border-border/70 px-4">
          <span className="flex gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-border" />
            <span className="h-2.5 w-2.5 rounded-full bg-border" />
            <span className="h-2.5 w-2.5 rounded-full bg-border" />
          </span>
          <span className="mx-auto rounded-lg bg-surface-alt px-3 py-1 text-xs font-medium leading-none text-text-secondary">
            pokemonvgcteamreport.com/s/k4ng
          </span>
          <span className="w-[42px]" />
        </div>

        <div className="p-4">
          {/* Title block */}
          <div className="text-lg font-extrabold leading-tight tracking-tight text-text-primary">Kangaskhan Tailwind</div>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-lg bg-accent-surface px-2 py-[3px] text-xs font-bold leading-none text-accent">Example</span>
            <span className="text-xs font-semibold leading-none text-text-tertiary">Reg M-D</span>
            <span className="ml-1"><Bar w="64px" /></span>
          </div>

          {/* The six */}
          <div className="mt-4 grid grid-cols-6 gap-2">
            {TEAM.map((species) => (
              <div key={species} className="flex flex-col items-center gap-2 rounded-xl bg-surface-alt/70 px-1 pb-2 pt-1">
                <FallbackSprite species={species} size={44} className="h-11 w-11 object-contain" loading="eager" />
                <Bar w="70%" />
              </div>
            ))}
          </div>

          {/* Author note — the reason reports exist */}
          <Card className="mt-4">
            <div className="flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-accent/80" />
              <Bar w="72px" tone="bg-text-tertiary/40" />
            </div>
            <p className="mt-2 text-sm leading-snug text-text-primary">
              Lead Kangaskhan + Incineroar. Double Fake Out buys a free Tailwind turn.
            </p>
          </Card>

          {/* Speed tiers */}
          <div className="mt-4">
            <div className="text-xs font-bold leading-none text-text-secondary">Speed tiers</div>
            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-3">
                <span className="w-[64px]"><Bar w="52px" /></span>
                <span className="h-2 flex-1 rounded-full bg-surface-alt"><span className="block h-2 w-[88%] rounded-full bg-border" /></span>
              </div>
              <div className="-mx-2 flex items-center gap-3 rounded-lg bg-accent-surface px-2 py-2">
                <span className="w-[64px] text-xs font-bold leading-none text-text-primary">Garchomp</span>
                <span className="h-2 flex-1 rounded-full bg-surface"><span className="block h-2 w-[76%] rounded-full bg-accent" /></span>
                <span className="font-[family-name:var(--font-mono)] text-xs font-bold leading-none text-text-primary">169</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-[64px]"><Bar w="44px" /></span>
                <span className="h-2 flex-1 rounded-full bg-surface-alt"><span className="block h-2 w-[61%] rounded-full bg-border" /></span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-[64px]"><Bar w="56px" /></span>
                <span className="h-2 flex-1 rounded-full bg-surface-alt"><span className="block h-2 w-[47%] rounded-full bg-border" /></span>
              </div>
            </div>
          </div>

          {/* One calc, in the % range players already read */}
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-border p-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold leading-snug text-text-primary">-1 Garchomp Earthquake vs Incineroar</div>
              <div className="mt-2"><Bar w="55%" /></div>
            </div>
            <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-text-primary">52–61%</span>
          </div>
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-border p-4">
            <div className="flex-1 space-y-2"><Bar w="70%" /><Bar w="40%" /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
