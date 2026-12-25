"use client";

import Link from "next/link";


import { PageFooter } from "@/components/layout/PageFooter";
import { JsonLd } from "@/components/seo/JsonLd";
import { useEffect } from "react";
import { usePostHog } from "@/components/providers/PostHogProvider";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { INDY_TOP_CUT } from "@/data/indy-top-cut";
import { homeSpriteUrl } from "@/lib/utils/sprite-slug";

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
import { championsTypeStyle } from "@/components/champions/type-colors";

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

export function ChampionsContent() {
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
      <main className="min-h-screen bg-background pb-24 sm:pb-0">
        {/* Hero: the live format first, no marketing band */}
        <section className="pt-12 sm:pt-16 pb-10 sm:pb-12">
          <div className="max-w-5xl mx-auto px-4">
            <h1 className="text-[2.25rem] sm:text-5xl font-extrabold text-text-primary tracking-[-0.03em] leading-[1.05]">
              Pokemon Champions <span className="text-accent">VGC team reports</span>
            </h1>
            <p className="mt-4 max-w-xl text-base sm:text-lg text-text-secondary leading-relaxed">
              Reg M-D is the live format until 3 March 2027. Paste a team and the report checks it against the format, with Megas, SP spreads, speed tiers and damage calcs.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center justify-center gap-2 px-5 bg-accent text-accent-foreground text-sm font-bold rounded-xl hover:brightness-110 transition-[filter]"
              >
                Build a team report
              </Link>
              <Link
                href="/explore?regulation=Reg+M-A"
                className="inline-flex min-h-11 items-center justify-center px-5 text-sm font-bold text-text-secondary hover:text-text-primary border border-border hover:border-text-tertiary/40 rounded-xl transition-colors"
              >
                Explore Champions teams
              </Link>
            </div>
          </div>
        </section>

        {/* On this page: the hub is long, so the jobs people come for are one tap away */}
        <nav aria-label="On this page" className="sticky top-14 sm:top-16 z-30 border-y border-border/70 bg-background/90 backdrop-blur-xl">
          <ul className="max-w-5xl mx-auto px-4 flex gap-1 overflow-x-auto scrollbar-none">
            {[
              ["#megas", "Megas"],
              ["#sample-teams", "Sample teams"],
              ["#top-cut", "Top cut"],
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

        {/* What is Pokemon Champions */}
        <section className="max-w-5xl mx-auto px-4 py-12">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-5">
            What is Pokemon Champions?
          </h2>
          <div className="space-y-4 text-text-secondary text-sm leading-relaxed">
            <p>
              Pokemon Champions is the new competitive Pokemon battle game and the official platform
              for the 2026 Play! Pokemon Championship Series. It replaces Pokemon Scarlet &amp; Violet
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
        <section id="megas" className="max-w-5xl mx-auto px-4 py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-2">
            Every Legal Mega Evolution
          </h2>
          <p className="text-sm text-text-secondary mb-8 max-w-2xl leading-relaxed">
            All {TOTAL_MEGAS} Mega Evolutions legal in Pokemon Champions, grouped by the regulation
            they can be played in. Pick one for its stats, ability, Mega Stone, SP spreads, and
            community team reports.
          </p>
          {MEGA_GROUPS.map((group) => (
            <div key={group.id} className="mb-10 last:mb-0">
              <h3
                id={group.id}
                className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight"
              >
                {group.heading}{" "}
                <span className="text-xs font-bold text-text-tertiary align-middle">
                  ({group.megas.length})
                </span>
              </h3>
              <p className="text-xs text-text-secondary mt-1 mb-4 max-w-2xl leading-relaxed">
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
                          {mon.reg !== "M-A" && (
                            <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent-surface text-accent border border-accent/20 whitespace-nowrap">
                              Reg {mon.reg}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-tertiary mt-0.5">{mon.ability}</p>
                        <div className="flex gap-1.5 mt-2">
                          {mon.types.map((t) => (
                            <span
                              key={t}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={championsTypeStyle(t)}
                            >
                              {t}
                            </span>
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
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 whitespace-nowrap">
                            Coming Soon
                          </span>
                        </div>
                        <p className="text-xs text-text-tertiary/70 mt-0.5">{mon.ability}</p>
                        <div className="flex gap-1.5 mt-2">
                          {mon.types.map((t) => (
                            <span
                              key={t}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={championsTypeStyle(t)}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-text-tertiary/60 mt-2 italic">Sprite unavailable</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {/* Sample Teams */}
        <section id="sample-teams" className="max-w-5xl mx-auto px-4 py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-2">
            Sample Teams to Get You Started
          </h2>
          <p className="text-sm text-text-secondary mb-6">
            New to Champions format? Try one of these classic archetypes and build your first report in seconds.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {CHAMPIONS_SAMPLE_TEAMS.map((team) => (
              <div
                key={team.id}
                className="rounded-xl border border-border bg-surface p-5 flex flex-col gap-3"
              >
                <div>
                  <h3 className="text-sm font-extrabold text-text-primary">{team.name}</h3>
                  <p className="text-xs text-text-secondary mt-1 leading-relaxed">{team.description}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {team.pokemon.map((species) => (
                    <span
                      key={species}
                      className="text-[10px] font-bold text-text-secondary bg-surface-alt border border-border px-2 py-0.5 rounded-full capitalize"
                    >
                      {species.replace(/-/g, " ")}
                    </span>
                  ))}
                </div>
                <Link
                  href={`/?sample=${team.id}`}
                  className="mt-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-accent-surface text-accent text-xs font-bold rounded-lg hover:bg-accent hover:text-accent-foreground transition-colors"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  Try this team
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Champions Meta Snapshot */}
        <MetaSnapshot />

        {/* Indy Regionals Top Cut */}
        <section id="top-cut" className="max-w-5xl mx-auto px-4 py-12 scroll-mt-32">
          <div className="flex flex-col sm:flex-row sm:items-end gap-2 mb-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight">
              Indianapolis Regionals Top Cut
            </h2>
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full self-start sm:self-auto mb-0.5">
              Sample — May 29-31, 2026
            </span>
          </div>
          <p className="text-sm text-text-secondary mb-1">
            The inaugural Champions format Regional Championship. These are representative archetypes from the Regulation M-A meta.
          </p>
          <p className="text-xs text-text-tertiary mb-6">
            Real results will be published on{" "}
            <a
              href="https://play.limitlesstcg.com/tournaments"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline underline-offset-2 hover:opacity-80 transition-opacity"
            >
              Limitless TCG
            </a>{" "}
            once the tournament concludes.
          </p>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm border-collapse" aria-label="Indianapolis Regionals top cut teams">
              <caption className="sr-only">
                Indianapolis Regionals Top Cut — Sample representatives from the Regulation M-A meta. Columns: placement, player, team Pokémon, and Limitless link.
              </caption>
              <thead>
                <tr className="bg-surface-alt border-b border-border">
                  <th scope="col" className="text-left text-xs font-extrabold text-text-tertiary uppercase tracking-wider px-4 py-3 w-16">
                    Place
                  </th>
                  <th scope="col" className="text-left text-xs font-extrabold text-text-tertiary uppercase tracking-wider px-4 py-3">
                    Player
                  </th>
                  <th scope="col" className="text-left text-xs font-extrabold text-text-tertiary uppercase tracking-wider px-4 py-3">
                    Team
                  </th>
                  <th scope="col" className="text-xs font-extrabold text-text-tertiary uppercase tracking-wider px-4 py-3 w-20">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {INDY_TOP_CUT.map((entry, idx) => (
                  <tr
                    key={`${entry.placement}-${idx}`}
                    className="border-b border-border last:border-0 bg-surface hover:bg-surface-alt transition-colors"
                  >
                    <td className="px-4 py-3 font-extrabold text-accent whitespace-nowrap">
                      {entry.placement}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-sm font-bold text-text-primary">
                        {entry.country} {entry.player}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {entry.species.map((name) => {
                          return (
                            <span
                              key={name}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-text-secondary bg-surface-alt border border-border px-2 py-0.5 rounded-full"
                            >
                              <img
                                src={homeSpriteUrl(name)}
                                alt={name}
                                width={20}
                                height={20}
                                loading="lazy"
                                className="object-contain"
                                style={{ maxWidth: 20, maxHeight: 20 }}
                              />
                              {name}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {entry.limitlessUrl ? (
                        <a
                          href={entry.limitlessUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                           className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-bold text-accent hover:underline active:opacity-70"
                          aria-label={`View ${entry.player} team on Limitless`}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                            <polyline points="15 3 21 3 21 9" />
                            <line x1="10" y1="14" x2="21" y2="3" />
                          </svg>
                          View
                        </a>
                      ) : (
                        <span className="text-xs text-text-tertiary">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-text-tertiary mt-3 text-center">
            Full bracket and team lists:{" "}
            <a
              href="https://play.limitlesstcg.com/tournaments"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-accent underline underline-offset-2 hover:opacity-80 active:opacity-70 transition-opacity"
            >
              play.limitlesstcg.com/tournaments
            </a>
          </p>
        </section>

        {/* How it works */}
        <section id="how-to" className="max-w-5xl mx-auto px-4 py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-5">
            How to Create a Champions Team Report
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { step: "1", title: "Paste Your Team", desc: "Export your team from Pokemon Showdown or PokePaste and paste it into the editor. Mega Evolutions are automatically detected." },
              { step: "2", title: "Add Notes & Calcs", desc: "Add strategy notes, damage calculations, spread notes, and matchup plans for each Pokemon. Tag with Reg M-A, M-B, M-C or M-D." },
              { step: "3", title: "Share & Discover", desc: "Share your report with a link, embed it on Discord, or make it public for the community to explore and learn from." },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="w-10 h-10 rounded-full bg-accent-surface text-accent font-extrabold text-lg flex items-center justify-center mx-auto mb-3">
                  {item.step}
                </div>
                <h3 className="text-sm font-bold text-text-primary mb-1">{item.title}</h3>
                <p className="text-xs text-text-secondary leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* EV → SP converter */}
        <section id="sp-guide" className="max-w-5xl mx-auto px-4 py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-2">
            Still Thinking in EVs?
          </h2>
          <p className="text-sm text-text-secondary mb-5 max-w-2xl leading-relaxed">
            Champions swaps EVs for Stat Points — 66 in total, 32 max per stat.
            The first SP costs 4 EVs and every one after it costs 8, which is why
            the conversion trips people up. Our free converter does the math both ways.
          </p>
          <Link
            href="/tools/ev-to-sp"
            className="inline-flex min-h-11 items-center gap-2 px-4 py-2 bg-surface border border-border text-sm font-bold text-text-primary rounded-xl hover:border-accent/40 focus:outline-none focus:ring-2 focus:ring-accent/40 active:scale-[0.97] transition-all"
          >
            Open the EV to SP Converter
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </Link>
        </section>

        {/* Key Events */}
        <section id="calendar" className="max-w-5xl mx-auto px-4 py-12 scroll-mt-32">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-5">
            2026 Champions Tournament Calendar
          </h2>
          <div className="space-y-3">
            {[
              { date: "April 8", event: "Pokemon Champions Launch", tag: "Release" },
              { date: "May 1-4", event: "Global Challenge 2026 I", tag: "Online" },
              { date: "May 29-31", event: "Indianapolis Regionals", tag: "Regional" },
              { date: "June 12-14", event: "NA International Championships", tag: "International" },
              { date: "August 28-30", event: "2026 World Championships", tag: "Worlds" },
            ].map((e) => (
              <div
                key={e.event}
                className="flex items-center gap-4 p-3 rounded-xl border border-border bg-surface"
              >
                <span className="text-xs font-bold text-accent whitespace-nowrap w-24 text-right">
                  {e.date}
                </span>
                <span className="text-sm font-bold text-text-primary flex-1">{e.event}</span>
                <span className="text-[10px] font-bold text-text-tertiary bg-surface-alt px-2 py-0.5 rounded-full">
                  {e.tag}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="max-w-5xl mx-auto px-4 py-16 text-center">
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight mb-5">
            Ready for Champions?
          </h2>
          <p className="text-sm text-text-secondary mb-6 max-w-lg mx-auto">
            Create your first Pokemon Champions team report in under a minute.
            Free, no account required.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-8 py-3 bg-accent text-accent-foreground text-sm font-bold rounded-xl hover:brightness-110 shadow-lg shadow-accent/30 transition-all"
          >
            Start Building
          </Link>
        </section>
      </main>

      <PageFooter />
    </>
  );
}
