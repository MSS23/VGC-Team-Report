import Link from "next/link";
import en from "@/lib/i18n/translations/en";
import { resolveSlug } from "@/lib/utils/sprite-slug";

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

const POKEMON_SPRITES = ["kangaskhan-mega", "salamence-mega", "incineroar", "charizard-megay", "groudon-primal", "metagross-mega"];

const LANDING_STEPS = [
  { step: "1", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2", title: "Paste your team", desc: "Import any PokéPaste or PokeBin URL, rental code, or Showdown export" },
  { step: "2", icon: "M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z", title: "Add your notes", desc: "Damage calcs, matchup plans, and strategy" },
  { step: "3", icon: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100-8 4 4 0 000 8M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75", title: "Share with anyone", desc: "Public link, presentation mode, or PDF export" },
];

export function LandingSprites() { return (
      <div className="flex justify-center gap-3 sm:gap-5 mb-4 sm:mb-8 overflow-hidden">
        {POKEMON_SPRITES.map((name) => (
          <picture key={name}>
            <source
              media="(max-width: 639px), (prefers-reduced-motion: reduce)"
              srcSet={`https://play.pokemonshowdown.com/sprites/home/${resolveSlug(name)}.png`}
            />
            <img
              src={`https://play.pokemonshowdown.com/sprites/ani/${resolveSlug(name)}.gif`}
              alt=""
              width={64}
              height={64}
              className="w-11 h-11 sm:w-16 sm:h-16 object-contain drop-shadow-lg"
              loading="eager"
            />
          </picture>
        ))}
      </div>
); }

export function LandingSteps() { return <>
          {LANDING_STEPS.map((item) => (
            <div
              key={item.step}
              className="flex-1 flex items-start gap-3 p-3 rounded-xl bg-surface border border-border"
            >
              <div className="w-7 h-7 rounded-lg bg-accent-surface flex items-center justify-center flex-shrink-0">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
                  <path d={item.icon} />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-text-primary">{item.title}</p>
                <p className="text-[10px] text-text-tertiary leading-snug mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
</>; }

export function LandingFeedback() { return <>
      {/* Feedback callout */}
      <div className="mt-6 sm:mt-8">
        <a
          href="/feedback"
          className="group flex items-start gap-3 p-4 rounded-xl bg-surface border border-border hover:border-accent/30 transition-all"
        >
          <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0 group-hover:bg-accent/15 transition-colors">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">Got a feature idea or found a bug?</p>
            <p className="text-xs text-text-tertiary mt-0.5 leading-relaxed">
              Your feedback shapes this tool. Suggest features, report issues, or tell us what you&apos;d improve.
            </p>
          </div>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-text-tertiary group-hover:text-accent group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-1">
            <polyline points="9,18 15,12 9,6" />
          </svg>
        </a>
      </div>
</>; }

/** The hero exactly as `PasteInput` paints it, so the shell and the hydrated page agree. */
function LandingHero() {
  return (
    <div className="text-center mb-3 sm:mb-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight leading-tight">
        {en.appTitle}
        <span className="text-accent"> {en.appTitleAccent}</span>
      </h1>
      <p className="text-sm sm:text-base text-text-secondary mt-3 font-semibold max-w-md mx-auto">
        {en.appSubtitle}
      </p>
      <p className="text-xs sm:text-sm text-text-tertiary mt-2 leading-relaxed max-w-lg mx-auto">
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
    <section aria-labelledby="what-is-a-vgc-team-report" className="mt-8 sm:mt-10 space-y-6">
      <div>
        <h2 id="what-is-a-vgc-team-report" className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
          What is a VGC team report?
        </h2>
        <p className="text-sm text-text-secondary mt-2 leading-relaxed">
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
        <p className="text-sm text-text-secondary mt-2 leading-relaxed">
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
        <p className="text-sm text-text-secondary mt-2 leading-relaxed">
          Players getting ready for a regional or a local, teammates passing a team around before an event, and
          creators who want a readable page to link next to a video or a tournament result. A finished report reads
          in any browser, runs in presentation mode for teaching, and exports to PDF for printing.
        </p>
        <div className="flex flex-wrap items-center gap-2 mt-3">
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
export function LandingShell() {
  return (
    <div className="w-full max-w-3xl mx-auto px-4 pt-3 pb-8 sm:pb-4">
      <p role="status" className="sr-only">Loading team builder...</p>
      <LandingSprites />
      <LandingHero />
      <div className="mb-4 sm:mb-8">
        <div className="flex flex-col sm:flex-row items-stretch gap-3">
          <LandingSteps />
        </div>
      </div>
      <p className="text-xs text-text-tertiary font-medium mb-2 px-1">{en.appInputHint}</p>
      <div aria-hidden className="w-full h-40 sm:h-56 bg-surface border-2 border-border rounded-xl" />
      <LandingAbout />
    </div>
  );
}
