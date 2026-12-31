import type { ReactNode } from "react";
import Link from "next/link";
import en from "@/lib/i18n/translations/en";
import { ReportPreview } from "./ReportPreview";

/**
 * Server-rendered landing content for `/`.
 *
 * Why this file exists: `HomePageClient` is a client component whose
 * `useHomePage()` hook calls `useSearchParams()`. During static prerender that
 * bails the whole client subtree out to the nearest Suspense fallback, so
 * everything passed *into* `HomePageClient` — including the slots below —
 * disappears from `.next/server/app/index.html`. Before this file existed the
 * prerendered homepage carried 91 visible characters, no `<h1>` and no `<h2>`:
 * a crawler or an AI assistant fetching the site saw "Loading team builder...".
 *
 * `LandingShell` is therefore used as the Suspense *fallback*, which Next.js
 * renders on the server and emits into the static HTML. It mirrors what
 * `PasteInput` paints after hydration (same copy, same classes), so no visitor
 * sees different content from a crawler, and nothing is hidden or duplicated:
 * React swaps the shell out wholesale the moment the client tree hydrates.
 *
 * `LandingAbout` is the one genuinely new section. It rides the `feedback`
 * slot as well as the shell so that it keeps rendering after hydration on the
 * landing screen only — `/` also renders shared reports at `/?s=…`, and that
 * view must not grow an explainer under it.
 *
 * No FAQPage / HowTo JSON-LD belongs on this page (VGC-317). The copy here is
 * prose, not a marked-up Q&A.
 *
 * Guarded by `src/app/__tests__/homepage-prerender.test.tsx`.
 */

const LANDING_STEPS = [
  { step: "1", title: "Paste your team", desc: "A Showdown export, PokéPaste or PokeBin URL, or a rental code." },
  { step: "2", title: "Add your notes", desc: "Damage calcs, speed benchmarks, leads and matchup plans." },
  { step: "3", title: "Share the link", desc: "Public or link-only, with presentation mode and PDF export." },
];

/** Live-format chip above the hero title. Static English, like the rest of the landing copy. */
export function HeroEyebrow() {
  return (
    <Link
      href="/champions"
      className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-text-tertiary/40 transition-colors"
    >
      Pok&eacute;mon Champions Reg M-D supported
      <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5">&rarr;</span>
    </Link>
  );
}

export function LandingSteps() { return (
  <section aria-labelledby="how-it-works" className="mt-16 sm:mt-16">
    <h2 id="how-it-works" className="text-base font-semibold text-text-primary">How it works</h2>
    <ol className="mt-4 grid gap-6 sm:grid-cols-3 sm:gap-8">
      {LANDING_STEPS.map((item) => (
        <li key={item.step} className="flex gap-4 border-t border-border pt-4">
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-text-primary font-[family-name:var(--font-mono)] text-xs font-bold text-background">
            {item.step}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-text-primary">{item.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-text-secondary">{item.desc}</p>
          </div>
        </li>
      ))}
    </ol>
  </section>
); }

/** The hero exactly as `PasteInput` paints it, so the shell and the hydrated page agree. */
function LandingHero() {
  return (
    <div>
      <HeroEyebrow />
      <h1 className="mt-6 text-4xl sm:text-5xl font-extrabold text-text-primary tracking-[-0.03em] leading-[1.05]">
        {en.appTitle}
        <span className="text-accent"> {en.appTitleAccent}</span>
      </h1>
      <p className="mt-4 max-w-lg text-base sm:text-lg leading-relaxed text-text-secondary">
        {en.appMission}
      </p>
    </div>
  );
}

/**
 * Always-visible explainer. Plain prose about what the product is, kept
 * factual: everything claimed here is a feature the report actually renders.
 */
export function LandingAbout() {
  return (
    <section aria-labelledby="what-is-a-vgc-team-report" className="mt-16 sm:mt-16 grid gap-8 sm:grid-cols-3 sm:gap-12">
      <div>
        <h2 id="what-is-a-vgc-team-report" className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
          What is a VGC team report?
        </h2>
        <p className="text-base text-text-secondary mt-2 leading-relaxed">
          A VGC team report is a shareable write-up of a Pokémon VGC team. It lists all six Pokémon with their held
          items, abilities, Tera types, natures, moves and stat spreads, then adds the context a bare paste leaves
          out: what each spread survives, where the team sits in the speed tiers, which leads to bring, and how you
          plan to play the matchups you expect. Paste a Pokémon Showdown export, a PokéPaste or PokeBin URL or a rental code and
          VGC Team Report builds that report for you, then hands you a link to send to a teammate or publish.
        </p>
      </div>
      <div>
        <h2 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
          Which formats are supported?
        </h2>
        <p className="text-base text-text-secondary mt-2 leading-relaxed">
          Classic VGC regulations work out of the box, and so does Pokémon Champions — Regulation M-A, M-B, M-C and M-D.
          Champions teams are built with Stat Points (SP) instead of EVs, 66 points in total and no more than 32 in a
          single stat, so Champions reports convert and check every spread against the regulation you choose,
          alongside its Mega Stone list, its dex and the two-restricted limit.
        </p>
      </div>
      <div>
        <h2 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
          Who is it for?
        </h2>
        <p className="text-base text-text-secondary mt-2 leading-relaxed">
          Players getting ready for a regional or a local, teammates passing a team around before an event, and
          creators who want a readable page to link next to a video or a tournament result. A finished report reads
          in any browser, runs in presentation mode for teaching, and exports to PDF for printing.
        </p>
        <div className="-ml-3 mt-3 flex flex-col items-start">
          <Link
            href="/faq"
            className="inline-flex min-h-11 items-center px-3 py-2 text-sm font-bold text-text-secondary hover:text-text-primary hover:bg-surface-alt rounded-lg transition-colors"
          >
            Read the FAQ
          </Link>
          <Link
            href="/champions"
            className="inline-flex min-h-11 items-center px-3 py-2 text-sm font-bold text-text-secondary hover:text-text-primary hover:bg-surface-alt rounded-lg transition-colors"
          >
            Pokémon Champions guide
          </Link>
          <Link
            href="/explore"
            className="inline-flex min-h-11 items-center px-3 py-2 text-sm font-bold text-text-secondary hover:text-text-primary hover:bg-surface-alt rounded-lg transition-colors"
          >
            Explore published teams
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * The static HTML for `/`. Served as the Suspense fallback while the team
 * builder hydrates, and the only version of the page a non-JS crawler sees.
 */
export function LandingShell({ tournamentTeams }: { tournamentTeams?: ReactNode }) {
  return (
    <div className="page-container pt-8 sm:pt-16 pb-8">
      <p role="status" className="sr-only">Loading team builder...</p>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12">
        <div className="min-w-0">
          <LandingHero />
          <div aria-hidden className="mt-8 h-[291px] sm:h-[323px] rounded-2xl border border-border bg-surface" />
        </div>
        <div className="hidden lg:block lg:pt-2">
          <ReportPreview />
        </div>
      </div>
      {tournamentTeams}
      <LandingSteps />
      <LandingAbout />
    </div>
  );
}
