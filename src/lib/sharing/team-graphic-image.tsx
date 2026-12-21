import { ImageResponse } from "next/og";
import { applyPrivateFieldRedaction } from "@/lib/sharing/redact-paste";
import { resolveOgSprite } from "@/lib/sharing/og-sprite";
import { POKEMON_TYPES_MAP } from "@/lib/data/pokemon-types-map";
import { TYPE_COLORS } from "@/lib/utils/type-colors";

interface OGPokemon {
  species: string;
  item: string | null;
  ability: string | null;
  teraType: string | null;
  types: string[];
}

function parseTeamForGraphic(paste: string): OGPokemon[] {
  const blocks = paste.trim().split(/\n\s*\n/);
  const team: OGPokemon[] = [];

  for (const block of blocks) {
    const lines = block.trim().split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const firstLine = lines[0];
    let item: string | null = null;
    const [before, ...rest] = firstLine.split(" @ ");
    if (rest.length > 0) item = rest.join(" @ ").trim();

    const namePart = before.trim().replace(/\s*\([MF]\)\s*$/, "");
    const nicknameMatch = namePart.match(/^.+\((.+)\)$/);
    const species = nicknameMatch ? nicknameMatch[1].trim() : namePart;

    let ability: string | null = null;
    let teraType: string | null = null;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].replace(/[\u00a0]/g, " ");
      if (/^Ability:\s*/i.test(line)) ability = line.replace(/^Ability:\s*/i, "").trim();
      else if (/^Tera Type:\s*/i.test(line)) teraType = line.replace(/^Tera Type:\s*/i, "").trim();
    }

    const slug = species.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    const types: string[] = POKEMON_TYPES_MAP[slug] ?? [];

    if (species) team.push({ species, item, ability, teraType, types });
  }

  return team.slice(0, 6);
}

/**
 * Type-badge colours for the share card, projected from the canonical
 * `@/lib/utils/type-colors` palette.
 *
 * This file used to carry its own `TYPE_BG` (all 18 types) plus a `TYPE_TEXT`
 * dark-ink override for only Electric/Ice/Ground/Steel, falling back to white
 * everywhere else. The canonical map gives dark ink to fourteen types, so the
 * nine remaining pastels rendered white ink at 2.08:1 (Grass) to 3.15:1
 * (Psychic) — all far under the WCAG AA 4.5:1 floor for the 8–14px badge text.
 * Reading the canonical pairs means the contrast guard in
 * `src/lib/utils/__tests__/type-colors.a11y.test.ts` now covers this surface too.
 *
 * Satori (the `next/og` renderer) resolves no CSS custom properties, Tailwind
 * classes, `color-mix()` or `oklch()`, so the pairs are resolved to the
 * concrete hex values the canonical map already stores — the same pure
 * projection `src/components/champions/type-colors.ts` does for the pills. No
 * colour is restated here.
 */
const TYPE_BADGE_COLORS: Record<string, { background: string; color: string }> =
  Object.fromEntries(
    Object.entries(TYPE_COLORS).map(([type, { bg, text }]) => [type, { background: bg, color: text }]),
  );

/**
 * Unknown type strings (generated data has shipped oddities like "Bird") keep
 * the card's pre-existing neutral grey; white on #666666 is 5.74:1.
 */
const NEUTRAL_TYPE_BADGE = { background: "#666666", color: "#FFFFFF" } as const;

/** Background + readable ink for one type badge. Never pairs white with a pastel. */
export function typeBadgeColors(type: string): { background: string; color: string } {
  return TYPE_BADGE_COLORS[type] ?? NEUTRAL_TYPE_BADGE;
}

function getPlacementStyle(placement: string) {
  const p = placement.toLowerCase().trim();
  if (p === "1st" || p === "1" || p === "winner" || p === "champion") {
    return { bg: "rgba(250,204,21,0.12)", border: "rgba(250,204,21,0.45)", text: "#FCD34D" };
  }
  if (p === "2nd" || p === "2" || p === "finalist" || p === "runner-up") {
    return { bg: "rgba(203,213,225,0.10)", border: "rgba(203,213,225,0.35)", text: "#E2E8F0" };
  }
  if (p === "3rd" || p === "3") {
    return { bg: "rgba(251,146,60,0.10)", border: "rgba(251,146,60,0.35)", text: "#FDBA74" };
  }
  return { bg: "rgba(244,63,94,0.08)", border: "rgba(244,63,94,0.25)", text: "#FDA4AF" };
}

/** Size of the "wide" graphic: the standard 1.91:1 link preview (VGC-416). */
export const WIDE_GRAPHIC_SIZE = { width: 1200, height: 630 } as const;

/** One line, cut with an ellipsis: long text must not push the team out of the wide card. */
const oneLine = (maxWidth: number) =>
  ({ maxWidth, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }) as const;

/**
 * Render a share's team graphic PNG. Shared by GET /api/team-graphic and the
 * publish-time og:image pre-render (`publishShareOgImage`), so the unfurl card
 * and the downloadable graphic can never drift apart.
 */
export async function renderTeamGraphic(
  data: Record<string, unknown>,
  style: string,
  cacheControl: string,
): Promise<ImageResponse> {
  // Honour creator-hidden fields (`privateFields`, VGC-142) through the same
  // single helper the report API, the `/s/[id]` hero and the fork route use, so
  // the PNG can never reveal what the report page redacts — today that is the
  // held item, and anything the helper learns to hide later is covered
  // automatically (VGC-358). Applied for every viewer, owner included: a
  // graphic exists to be posted somewhere public, and a viewer-dependent body
  // is exactly what must not be edge-cached.
  const { data: viewable } = applyPrivateFieldRedaction(data);
  const paste = (viewable.paste as string) ?? "";
  const tournamentName = (data.tournamentName as string) ?? "";
  const placement = (data.placement as string) ?? "";
  const creatorName = (data.creatorName as string) ?? "";
  const record = (data.record as string) ?? "";
  const tags = (data.tags as { archetype?: string[]; regulation?: string; eventType?: string }) ?? {};
  const team = parseTeamForGraphic(paste);
  // Resolved up front: a missing or non-image sprite URL handed to the renderer
  // throws and fails the whole PNG. Null means "draw no sprite".
  const sprites = await Promise.all(team.map((mon) => resolveOgSprite(mon.species)));

  const isWrapped = style === "wrapped";
  const isWide = style === "wide";
  const sz = isWrapped
    ? { width: 1080, height: 1920 }
    : isWide
      ? WIDE_GRAPHIC_SIZE
      : { width: 800, height: 600 };
  const placementColors = placement ? getPlacementStyle(placement) : null;

  // ── Wrapped (Spotify-Wrapped style) layout ───────────────────────
  // Vertical 9:16 poster optimised for Twitter / Instagram / Discord
  // sharing. Loud gradient, big sprites, oversized title — designed to
  // stop the scroll. (VGC-141)
  if (isWrapped) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            background:
              "radial-gradient(circle at 25% 15%, rgba(225,29,72,0.55) 0%, transparent 45%), radial-gradient(circle at 80% 85%, rgba(99,102,241,0.55) 0%, transparent 45%), linear-gradient(165deg, #0A0820 0%, #160A35 50%, #08051A 100%)",
            fontFamily: "system-ui, sans-serif",
            padding: "80px 60px",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {/* Top: regulation badge */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 32 }}>
            {tags.regulation && (
              <div
                style={{
                  display: "flex",
                  fontSize: 24,
                  fontWeight: 900,
                  color: "#F0EEF8",
                  background: "rgba(255,255,255,0.08)",
                  border: "2px solid rgba(255,255,255,0.18)",
                  padding: "10px 24px",
                  borderRadius: 999,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                }}
              >
                {tags.regulation}
              </div>
            )}

            {/* Headline */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 12,
                textAlign: "center",
              }}
            >
              {placement && placementColors ? (
                <div
                  style={{
                    display: "flex",
                    fontSize: 96,
                    fontWeight: 900,
                    color: placementColors.text,
                    letterSpacing: "-0.04em",
                    lineHeight: 1,
                    textShadow: "0 4px 32px rgba(0,0,0,0.5)",
                  }}
                >
                  {placement}
                </div>
              ) : tournamentName ? (
                <div
                  style={{
                    display: "flex",
                    fontSize: 64,
                    fontWeight: 900,
                    color: "#F0EEF8",
                    letterSpacing: "-0.03em",
                    lineHeight: 1.05,
                    textAlign: "center",
                    maxWidth: 900,
                  }}
                >
                  My VGC Team
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    fontSize: 72,
                    fontWeight: 900,
                    color: "#F0EEF8",
                    letterSpacing: "-0.03em",
                    lineHeight: 1,
                  }}
                >
                  My VGC Team
                </div>
              )}
              {tournamentName && (
                <div
                  style={{
                    display: "flex",
                    fontSize: 36,
                    fontWeight: 700,
                    color: "#C4C2D8",
                    letterSpacing: "-0.01em",
                    textAlign: "center",
                    maxWidth: 900,
                  }}
                >
                  at {tournamentName}
                </div>
              )}
              {record && (
                <div
                  style={{
                    display: "flex",
                    fontSize: 28,
                    fontWeight: 700,
                    color: "#9898BE",
                    marginTop: 4,
                  }}
                >
                  {record}
                </div>
              )}
            </div>
          </div>

          {/* 3x2 sprite grid */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignContent: "center",
              gap: 24,
              maxWidth: 960,
              padding: "0 24px",
            }}
          >
            {team.map((mon, i) => {
              const spriteUrl = sprites[i];
              return (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 8,
                    width: 280,
                    padding: "20px 12px",
                    borderRadius: 24,
                    background:
                      "linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%)",
                    border: "1.5px solid rgba(255,255,255,0.08)",
                    boxShadow:
                      "0 12px 40px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.06)",
                  }}
                >
                  {spriteUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={spriteUrl}
                      alt={mon.species}
                      width={180}
                      height={180}
                      style={{ objectFit: "contain" }}
                    />
                  ) : (
                    <div style={{ width: 180, height: 180 }} />
                  )}
                  {mon.types.length > 0 && (
                    <div style={{ display: "flex", gap: 4 }}>
                      {mon.types.map((t, ti) => (
                        <div
                          key={ti}
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            ...typeBadgeColors(t),
                            padding: "3px 12px",
                            borderRadius: 6,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                          }}
                        >
                          {t}
                        </div>
                      ))}
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      fontSize: 22,
                      fontWeight: 800,
                      color: "#F0EEF8",
                      textAlign: "center",
                      maxWidth: 250,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {mon.species}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer: creator + branding */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
            }}
          >
            {creatorName && (
              <div
                style={{
                  display: "flex",
                  fontSize: 32,
                  fontWeight: 800,
                  color: "#F0EEF8",
                  letterSpacing: "-0.01em",
                }}
              >
                @{creatorName}
              </div>
            )}
            <div
              style={{
                display: "flex",
                fontSize: 18,
                fontWeight: 700,
                color: "#6A6A88",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              pokemonvgcteamreport.com
            </div>
          </div>
        </div>
      ),
      {
        ...sz,
        headers: {
          "Cache-Control": cacheControl,
        },
      },
    );
  }

  const spriteSize = isWide ? 112 : 84;
  const cardW = isWide ? 180 : 130;
  const cardGap = isWide ? 13 : 14;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
          background: "linear-gradient(165deg, #080812 0%, #0B0B1E 30%, #0F0D25 55%, #080810 100%)",
          fontFamily: "system-ui, sans-serif", padding: isWide ? "28px 40px" : "32px 40px",
          position: "relative", overflow: "hidden",
          gap: isWide ? 20 : 24,
        }}
      >
        {/* Top accent */}
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 3, display: "flex",
          background: "linear-gradient(90deg, transparent 5%, rgba(225,29,72,0.6) 28%, rgba(139,92,246,0.5) 50%, rgba(99,102,241,0.4) 72%, transparent 95%)",
        }} />

        {/* Header */}
        {(tournamentName || creatorName) && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {tournamentName && (
                <div style={{ fontSize: isWide ? 32 : 26, fontWeight: 800, color: "#F0EEF8", letterSpacing: "-0.02em", ...(isWide && oneLine(720)) }}>
                  {tournamentName}
                </div>
              )}
              {placement && placementColors && (
                <div style={{
                  fontSize: isWide ? 20 : 16, fontWeight: 800, color: placementColors.text,
                  background: placementColors.bg, border: `1.5px solid ${placementColors.border}`,
                  padding: "3px 12px", borderRadius: 7, ...(isWide && oneLine(180)),
                }}>
                  {placement}
                </div>
              )}
              {record && (
                <div style={{
                  fontSize: isWide ? 18 : 15, fontWeight: 700, color: "#A0A0C0",
                  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)",
                  padding: "3px 10px", borderRadius: 6, ...(isWide && oneLine(140)),
                }}>
                  {record}
                </div>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {creatorName && (
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: isWide ? 20 : 15 }}>
                  <span style={{ color: isWide ? "#9898BE" : "#505068" }}>by</span>
                  <span style={{ color: "#9898BE", fontWeight: 600, ...(isWide && oneLine(400)) }}>{creatorName}</span>
                </div>
              )}
              {tags.regulation && (
                <div style={{
                  fontSize: isWide ? 16 : 11, fontWeight: 700, color: "#8B8BBA",
                  background: "rgba(139,92,246,0.08)", border: "1px solid rgba(139,92,246,0.18)",
                  padding: "2px 8px", borderRadius: 4, ...(isWide && oneLine(160)),
                }}>
                  {tags.regulation}
                </div>
              )}
              {tags.archetype && tags.archetype.slice(0, 2).map((arch, i) => (
                <div key={i} style={{
                  fontSize: isWide ? 16 : 11, fontWeight: 700, color: "#8A8AAA",
                  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
                  padding: "2px 8px", borderRadius: 4, ...(isWide && oneLine(200)),
                }}>
                  {arch}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pokemon. Wide wraps to 3 x 2 (566px) so a square centre crop (630px) keeps all six. */}
        <div style={{
          display: "flex", alignItems: "flex-start", justifyContent: "center",
          gap: cardGap, flexWrap: "wrap", ...(isWide && { maxWidth: 3 * cardW + 2 * cardGap }),
        }}>
          {team.map((mon, i) => {
            const spriteUrl = sprites[i];

            return (
              <div key={i} style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              }}>
                <div style={{
                  display: "flex", flexDirection: "column", alignItems: "center",
                  width: cardW, borderRadius: 14, paddingBottom: 10, paddingTop: 4,
                  background: "linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%)",
                  border: "1px solid rgba(255,255,255,0.055)",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.04)",
                }}>
                  {spriteUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={spriteUrl} alt={mon.species} width={spriteSize} height={spriteSize} style={{ objectFit: "contain" }} />
                  ) : (
                    <div style={{ width: spriteSize, height: spriteSize }} />
                  )}
                  {/* Type badges */}
                  {mon.types.length > 0 && (
                    <div style={{ display: "flex", gap: 3, marginBottom: 4 }}>
                      {mon.types.map((t, ti) => (
                        <div key={ti} style={{
                          fontSize: isWide ? 12 : 8, fontWeight: 800, ...typeBadgeColors(t),
                          padding: "1px 5px", borderRadius: 3,
                          textTransform: "uppercase", letterSpacing: "0.04em",
                        }}>
                          {t}
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{
                    fontSize: isWide ? 16 : 13, fontWeight: 700, color: "#D0CEE0",
                    textAlign: "center", maxWidth: cardW - 10,
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  }}>
                    {mon.species}
                  </div>
                  {mon.item && (
                    <div style={{ fontSize: isWide ? 14 : 10, color: isWide ? "#A0A0C0" : "#6A6A88", textAlign: "center", marginTop: 2, ...(isWide && oneLine(cardW - 10)) }}>
                      {mon.item}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Branding: centred under the team on the wide card, where a corner would be cropped off. */}
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          ...(!isWide && { position: "absolute", bottom: 12, right: 24 }),
        }}>
          <div style={{ fontSize: isWide ? 20 : 11, fontWeight: 600, color: isWide ? "#A0A0C0" : "#3A3A58" }}>
            pokemonvgcteamreport.com
          </div>
        </div>
      </div>
    ),
    {
      ...sz,
      // Cache aggressively at the edge for public reports — share data is
      // stable, and unfurlers (Twitter/Discord/Slack/iMessage) cache OG
      // images for hours-to-days so a stale image never appears once a
      // share is published. Unlisted/private reports get a tighter policy;
      // see graphicCacheControl().
      headers: {
        "Cache-Control": cacheControl,
      },
    },
  );
}
