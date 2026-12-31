"use client";

import { Card } from "@/components/ui/Card";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";


import { PageFooter } from "@/components/layout/PageFooter";
import { JsonLd } from "@/components/seo/JsonLd";
import { useEffect, type ReactNode } from "react";
import { usePostHog } from "@/components/providers/PostHogProvider";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { eventsByDate } from "@/data/vgc-events";
import { CURRENT_CHAMPIONS_REG } from "@/lib/data/tags";
import { formatEventDates } from "@/lib/utils/event-dates";

import {
  CHAMPIONS_REG_MB_ONLY_MEGAS,
  CHAMPIONS_REG_MC_ONLY_MEGAS,
  CHAMPIONS_REG_MD_ONLY_MEGAS,
  getRegMAMegas,
  getRegMDMegas,
  getMegaRegulation,
  hasMegaSprite,
  type ChampionsReg,
  type MegaPokemonEntry,
} from "@/lib/data/mega-pokemon";
import { MetaSnapshot } from "@/components/champions/MetaSnapshot";
import { TypeBadge } from "@/components/report/TypeBadge";
import type { TeraType } from "@/lib/types/pokemon";

interface MegaCard {
  name: string;
  ability: string;
  types: string[];
  slug: string;
  hasSprite: boolean;
  /** Rotation the Mega was added in; legal from that reg onward. */
  reg: ChampionsReg;
}

function toCard(m: MegaPokemonEntry): MegaCard {
  return {
    name: m.displayName,
    ability: m.ability,
    types: m.types as string[],
    slug: m.slug,
    hasSprite: hasMegaSprite(m.dataKey),
    reg: getMegaRegulation(m.dataKey),
  };
}

// Grouped by regulation rather than filtered by a client-side control ON
// PURPOSE: every card has to be present in the server-rendered HTML so crawlers
// see all 75 internal links. This grid is the ONLY place on the site that links
// to a Mega detail page, and building it from getRegMAMegas() alone is what left
// the 16 Reg M-B Megas with zero inbound links (VGC-258).
//
// Newest rotation leads.
const MEGA_GROUPS: {
  id: string;
  heading: string;
  blurb: string;
  megas: MegaCard[];
}[] = [
  {
    id: "megas-reg-m-d",
    heading: "New in Regulation M-D",
    blurb:
      "Added in the current rotation (Dec 2, 2026 – Mar 3, 2027): Mega Latias, Mega Latios, Mega Heatran and Mega Tatsugiri in all three forms. Not legal in Regulation M-A, M-B or M-C.",
    megas: getRegMDMegas()
      .filter((m) => CHAMPIONS_REG_MD_ONLY_MEGAS.has(m.dataKey))
      .map(toCard),
  },
  {
    id: "megas-reg-m-c",
    heading: "Added in Regulation M-C",
    blurb:
      "Added when Champions rotated to Regulation M-C (Sep 9 – Dec 2, 2026), including the three Z Megas. Legal in M-C and M-D, not in M-A or M-B.",
    megas: getRegMDMegas()
      .filter((m) => CHAMPIONS_REG_MC_ONLY_MEGAS.has(m.dataKey))
      .map(toCard),
  },
  {
    id: "megas-reg-m-b",
    heading: "Added in Regulation M-B",
    blurb:
      "Added when Champions rotated to Regulation M-B. Legal in M-B, M-C and M-D, not in M-A.",
    megas: getRegMDMegas()
      .filter((m) => CHAMPIONS_REG_MB_ONLY_MEGAS.has(m.dataKey))
      .map(toCard),
  },
  {
    id: "megas-reg-m-a",
    heading: "Legal in every Champions regulation",
    blurb:
      "The launch-format Mega pool. Each regulation is a superset of the last, so every one of these is legal in M-A, M-B, M-C and M-D.",
    megas: getRegMAMegas().map(toCard),
  },
];

const TOTAL_MEGAS = MEGA_GROUPS.reduce((n, g) => n + g.megas.length, 0);

/** `today` is an ISO day from the server. `tournamentTeams` is rendered there too. */
export function ChampionsContent({ today, tournamentTeams }: { today: string; tournamentTeams: ReactNode }) {
  const posthog = usePostHog();
  useEffect(() => {
    posthog?.capture("champions_page_visited");
  }, [posthog]);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "Pokemon Champions VGC Team Reports",
          description: "Build, share, and discover competitive Pokemon Champions team reports with Mega Evolution support.",
          url: "https://pokemonvgcteamreport.com/champions",
          isPartOf: {
            "@type": "WebApplication",
            name: "VGC Team Report",
            url: "https://pokemonvgcteamreport.com",
          },
        }}
      />
      <main className="min-h-screen bg-background pb-8 sm:pb-0">
        {/* Hero: the live format first, no marketing band */}
        <section className="pt-12 sm:pt-16 pb-8 sm:pb-12">
          <div className="page-container">
            <h1 className="text-4xl sm:text-5xl font-extrabold text-text-primary tracking-[-0.03em] leading-[1.05]">
              Pokemon Champions <span className="text-accent">VGC team reports</span>
            </h1>
            <p className="mt-4 max-w-prose text-base sm:text-lg text-text-secondary leading-relaxed">
              Reg M-D is the live format until 3 March 2027. Paste a team and the report checks it against the format, with Megas, SP spreads, speed tiers and damage calcs.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3">
              <Link
                href="/"
                className={buttonClass()}
              >
                Build a team report
              </Link>
              <Link
                href="/explore"
                className={buttonClass({ variant: "secondary" })}
              >
                Explore Champions teams
              </Link>
            </div>
          </div>
        </section>

        {/* On this page: the hub is long, so the jobs people come for are one tap away */}
        <nav aria-label="On this page" className="sticky top-14 sm:top-16 z-30 border-y border-border/70 bg-background/90 backdrop-blur-xl">
          <ul className="page-container flex gap-1 overflow-x-auto scrollbar-none">
            {[
              ["#top-teams", "Tournament teams"],
              ["#megas", "Megas"],
              ["#sample-teams", "Sample teams"],
              ["#sp-guide", "EVs to SP"],
              ["#how-to", "Build a report"],
              ["#calendar", "Calendar"],
            ].map(([href, label]) => (
              <li key={href} className="flex-none">
                <a href={href} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section id="top-teams" className="page-container py-12 scroll-mt-32">{tournamentTeams}</section>

        {/* What is Pokemon Champions */}
        <section className="page-container py-12">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-6">
            What is Pokemon Champions?
          </h2>
          <div className="max-w-prose space-y-4 text-base leading-relaxed text-text-secondary">
            <p>
              Pokemon Champions is the new competitive Pokemon battle game and the official platform
              for the Play! Pokemon Championship Series. It replaces Pokemon Scarlet &amp; Violet
              as the VGC format, with <strong className="text-text-primary">Mega Evolution</strong> returning
              as the headline mechanic.
            </p>
            <p>
              The season opened on <strong className="text-text-primary">Regulation M-A</strong>, the
              format played at the Global Challenge (May 1-4), Indianapolis Regionals (May 29-31), and
              the NA International Championships (June 12-14). Reg M-A banned all Legendary and
              Restricted Pokemon — no Groudon, Kyogre, Calyrex, Miraidon, Koraidon, or other restricted
              picks — and allowed one Mega Evolution per battle from a pool of 59 legal Mega forms.
            </p>
            <p>
              <strong className="text-text-primary">Regulation M-B</strong> added 16 Megas including Mega
              Metagross, Mawile and Blaziken.{" "}
              <strong className="text-text-primary">Regulation M-C</strong> (Sep 9 – Dec 2, 2026) kept
              everything from M-B and added the Galar starters, Indeedee, Baxcalibur and more, plus six
              Megas — the Z Megas (Garchomp Z, Lucario Z, Absol Z) and Mega Salamence, Baxcalibur
              and Golisopod. The current format,{" "}
              <strong className="text-text-primary">Regulation M-D</strong> (Dec 2, 2026 – Mar 3, 2027),
              keeps everything from M-C and adds 24 Pokemon, including Latias, Latios, Heatran, the
              Regis, the Swords of Justice, Dondozo and Tatsugiri, plus Mega Latias, Mega Latios, Mega
              Heatran and Mega Tatsugiri — for {TOTAL_MEGAS} legal Mega forms. Restricted Pokemon stay
              banned, item clause applies, and you can still only Mega Evolve once per battle.
            </p>
          </div>
        </section>

        {/* Mega Pokemon index — grouped by regulation */}
        <section id="megas" className="page-container py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-2">
            Every legal Mega Evolution
          </h2>
          <p className="text-base text-text-secondary mb-8 max-w-prose leading-relaxed">
            All {TOTAL_MEGAS} Mega Evolutions legal in Pokemon Champions, grouped by the regulation
            they can be played in. Pick one for its stats, ability, Mega Stone, SP spreads, and
            community team reports.
          </p>
          {MEGA_GROUPS.map((group) => (
            <div key={group.id} className="mb-8 last:mb-0">
              <h3
                id={group.id}
                className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight"
              >
                {group.heading}{" "}
                <span className="text-xs font-bold text-text-tertiary align-middle">
                  ({group.megas.length})
                </span>
              </h3>
              <p className="text-sm text-text-secondary mt-1 mb-4 max-w-prose leading-relaxed">
                {group.blurb}
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 list-none p-0 m-0">
                {group.megas.map((mon) => (
                  <li key={mon.slug}>
                    {mon.hasSprite ? (
                      <Link
                        href={`/champions/${mon.slug}`}
                        className="block h-full rounded-xl border border-border bg-surface p-4 hover:border-accent/30 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                            {mon.name}
                          </h4>
                        </div>
                        <p className="text-sm text-text-tertiary mt-1">{mon.ability}</p>
                        <div className="flex gap-2 mt-2">
                          {mon.types.map((t) => (
                            <TypeBadge key={t} type={t as TeraType} />
                          ))}
                        </div>
                      </Link>
                    ) : (
                      // Sprite-less Megas (Meowstic, Raichu X/Y) have no landing
                      // page — Showdown ships no usable sprite, so the page would
                      // render broken. Surfaced as a non-clickable "Coming Soon"
                      // card instead.
                      // `opacity-60` used to dim the whole card, which dragged
                      // even the corrected type pills down to 2.2–3.5:1
                      // (VGC-344). The muted tokens, the amber "Coming Soon"
                      // badge and `cursor-not-allowed` already read as
                      // unavailable without fading the text.
                      <div
                        className="h-full rounded-xl border border-border bg-surface/60 p-4 cursor-not-allowed"
                        aria-disabled="true"
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-text-tertiary">{mon.name}</h4>
                          <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-amber-500/10 text-warning border border-amber-500/20 whitespace-nowrap">
                            Coming soon
                          </span>
                        </div>
                        <p className="text-sm text-text-tertiary mt-1">{mon.ability}</p>
                        <div className="flex gap-2 mt-2">
                          {mon.types.map((t) => (
                            <TypeBadge key={t} type={t as TeraType} />
                          ))}
                        </div>
                        <p className="text-sm text-text-tertiary mt-2 italic">Sprite unavailable</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {/* Sample Teams */}
        <section id="sample-teams" className="page-container py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-2">
            Sample teams to get you started
          </h2>
          <p className="text-base text-text-secondary mb-6">
            New to the format? These are examples, legal in {CURRENT_CHAMPIONS_REG}, not teams of real players. Open one to see a full report.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {CHAMPIONS_SAMPLE_TEAMS.map((team) => (
              <Card
                key={team.id} className="flex flex-col gap-3"
              >
                <div>
                  <h3 className="text-sm font-extrabold text-text-primary">{team.name}</h3>
                  <p className="text-sm text-text-secondary mt-1 leading-relaxed">{team.description}</p>
                </div>
                <p className="text-sm capitalize text-text-secondary">{team.pokemon.map((species) => species.replace(/-/g, " ")).join(", ")}</p>
                <Link
                  href={`/?sample=${team.id}`}
                  className={buttonClass({ variant: "secondary", className: "mt-auto" })}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  Try this team
                </Link>
              </Card>
            ))}
          </div>
        </section>

        {/* Champions Meta Snapshot */}
        <MetaSnapshot />

        {/* How it works */}
        <section id="how-to" className="page-container py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-6">
            How to create a Champions team report
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { step: "1", title: "Paste your team", desc: "Export your team from Pokemon Showdown or PokePaste and paste it into the editor. Mega Evolutions are automatically detected." },
              { step: "2", title: "Add notes and calcs", desc: "Add strategy notes, damage calculations, spread notes, and matchup plans for each Pokemon. Tag with Reg M-A, M-B, M-C or M-D." },
              { step: "3", title: "Share and discover", desc: "Share your report with a link, embed it on Discord, or make it public for the community to explore and learn from." },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="w-10 h-10 rounded-full bg-accent-surface text-accent font-extrabold text-lg flex items-center justify-center mx-auto mb-3">
                  {item.step}
                </div>
                <h3 className="text-sm font-bold text-text-primary mb-1">{item.title}</h3>
                <p className="text-sm text-text-secondary leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* EV → SP converter */}
        <section id="sp-guide" className="page-container py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-2">
            Still thinking in EVs?
          </h2>
          <p className="text-base text-text-secondary mb-6 max-w-prose leading-relaxed">
            Champions swaps EVs for Stat Points — 66 in total, 32 max per stat.
            The first SP costs 4 EVs and every one after it costs 8, which is why
            the conversion trips people up. Our free converter does the math both ways.
          </p>
          <Link
            href="/tools/ev-to-sp"
            className={buttonClass({ variant: "secondary" })}
          >
            Open the EV to SP converter
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </Link>
        </section>

        {/* Key Events */}
        <section id="calendar" className="page-container py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-6">
            Upcoming Champions tournaments
          </h2>
          <ul className="space-y-3">
            {eventsByDate(today).upcoming.slice(0, 6).map((event) => (
              <Card as="li" compact key={event.name} className="flex flex-col gap-x-4 gap-y-1 sm:flex-row sm:items-center">
                <span className="text-sm font-semibold text-text-secondary sm:w-44 sm:flex-none">{formatEventDates(event.start, event.end)}</span>
                <span className="text-sm font-bold text-text-primary flex-1">{event.name}</span>
                <span className="text-sm text-text-secondary">{event.regulation ?? "Regulation to be confirmed"}</span>
              </Card>
            ))}
          </ul>
          <Link href="/tournaments" className={buttonClass({ variant: "secondary", className: "mt-6" })}>
            Full calendar and results
          </Link>
        </section>

        {/* CTA */}
        <section className="page-container py-16 text-center">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-6">
            Ready for Champions?
          </h2>
          <p className="text-base text-text-secondary mb-6 max-w-lg mx-auto">
            Create your first Pokemon Champions team report in under a minute.
            Free, no account required.
          </p>
          <Link
            href="/"
            className={buttonClass()}
          >
            Start building
          </Link>
        </section>
      </main>

      <PageFooter />
    </>
  );
}
