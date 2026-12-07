import type { ReactNode } from "react";
import Link from "next/link";
import { PageFooter } from "@/components/layout/PageFooter";

/**
 * VGC-369 — the server-rendered homepage.
 *
 * `/` used to emit a 796-byte body with zero `<h1>` and one anchor (the root
 * layout's skip link). The cause is `useSearchParams()` in `useHomePage`
 * (`src/hooks/useHomePage.ts`): during a static prerender that call throws
 * `BailoutToCSRError`, which unwinds to the nearest Suspense boundary — the
 * one in `HomePageServer` — so the whole paste screen, *including* the
 * server-rendered sprite/step/feedback slots that are passed through it, was
 * built and then thrown away in favour of an 85-character "Loading team
 * builder..." paragraph. That paragraph was the entire document crawlers and
 * AI assistants saw for the site's most important URL.
 *
 * That `useSearchParams()` read cannot be deferred to an effect: it gates
 * `isInShareContext`, the share-context check documented at
 * `useHomePage.ts:40-70` that stops a viewed share from being persisted into
 * the visitor's own localStorage drafts. So the boundary stays, and the fix is
 * to make its fallback a real document instead of one line of text.
 *
 * Why this is the fallback rather than a sibling rendered above the boundary:
 * `HomePageClient` serves five different screens from this one route — the
 * paste screen, the report editor, the `?s=` shared view, presentation mode
 * and print/export. Anything rendered as a sibling of that boundary would
 * persist on all five, putting a landing hero above every shared report. A
 * fallback is discarded the moment the client tree hydrates, exactly like the
 * paragraph it replaces, so the interactive flow below is untouched.
 *
 * Nothing here is a header: `PersistentNavbar` deliberately prerenders `null`
 * on `/` so that `?s=` share links (which land on `/`) do not flash a second
 * header before hydration (SEO-NAVBAR-SSR, guarded by
 * `PersistentNavbar.ssr.test.tsx`). The navigation anchors this page owes
 * crawlers therefore arrive as in-content links and the standard `PageFooter`,
 * below the fold, where they cannot paint over an incoming share link.
 */

/**
 * In-content entry points to the rest of the site, with descriptive anchor
 * text. Deliberately not the `PageNavbar` link list: this is content, not a
 * second navigation bar, and the full link set follows in `PageFooter`.
 */
const ENTRY_POINTS = [
  {
    href: "/explore",
    title: "Explore team reports",
    desc: "Browse reports shared by other VGC players.",
  },
  {
    href: "/champions",
    title: "Pokémon Champions guides",
    desc: "Mega Evolution guides and Reg M legality for the Champions format.",
  },
  {
    href: "/compare",
    title: "Compare two teams",
    desc: "Put two teams side by side on stats, speed and coverage.",
  },
  {
    href: "/faq",
    title: "How the report builder works",
    desc: "What a team report includes and how sharing works.",
  },
] as const;

interface HomeLandingShellProps {
  /** `LandingSprites` — decorative, so it carries no alt text. */
  sprites?: ReactNode;
  /** `LandingSteps` — the three "how it works" cards. */
  steps?: ReactNode;
}

export function HomeLandingShell({ sprites, steps }: HomeLandingShellProps) {
  return (
    <>
      <main className="min-h-screen">
        <div className="w-full max-w-3xl mx-auto px-4 pt-3 pb-8">
          {sprites}

          <div className="text-center mb-6">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight leading-tight">
              VGC Team
              <span className="text-accent"> Report</span>
            </h1>
            <p className="text-sm sm:text-base text-text-secondary mt-3 font-semibold max-w-md mx-auto">
              Build, share, and discover competitive Pokémon team reports.
            </p>
            <p className="text-xs sm:text-sm text-text-tertiary mt-2 leading-relaxed max-w-lg mx-auto">
              Paste a Pokémon Showdown export, PokéPaste URL or rental code and
              get a structured VGC team report with damage calcs, speed tiers,
              SP spreads and matchup plans — then share it with one link.
              Supports every VGC format and Pokémon Champions Reg M.
            </p>
            {/* Keeps the announcement the 85-character fallback used to make. */}
            <p role="status" className="sr-only">
              Loading team builder...
            </p>
          </div>

          {steps ? (
            <section aria-labelledby="home-how-it-works" className="mb-8">
              <h2
                id="home-how-it-works"
                className="text-xs font-bold text-text-secondary uppercase tracking-wide mb-2"
              >
                How it works
              </h2>
              <div className="flex flex-col sm:flex-row gap-2">{steps}</div>
            </section>
          ) : null}

          <section aria-labelledby="home-entry-points">
            <h2
              id="home-entry-points"
              className="text-xs font-bold text-text-secondary uppercase tracking-wide mb-2"
            >
              Start here
            </h2>
            <ul className="grid sm:grid-cols-2 gap-2">
              {ENTRY_POINTS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="flex min-h-11 flex-col justify-center gap-0.5 p-3 rounded-xl bg-surface border border-border hover:border-accent/30 transition-colors"
                  >
                    <span className="text-sm font-bold text-text-primary">
                      {item.title}
                    </span>
                    <span className="text-xs text-text-tertiary leading-snug">
                      {item.desc}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <PageFooter />
    </>
  );
}
