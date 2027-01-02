import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { ITEM_ICON_SHEET, ITEM_ICON_SIZE, itemIconPosition } from "@/lib/data/item-icons";
import { resolveOgSprite, resolveOgPng } from "@/lib/sharing/og-sprite";
import { applyPrivateFieldRedaction, publicPaste } from "@/lib/sharing/redact-paste";
import { CARD_COLORS, latinLength, teamCardHeader, teamCardMembers, type TeamCardMember } from "@/lib/utils/team-card";
import { typeField } from "@/lib/utils/type-colors";

/** The standard 1.91:1 link preview (VGC-416). */
export const WIDE_GRAPHIC_SIZE = { width: 1200, height: 630 } as const;

const { width: WIDTH, height: HEIGHT } = WIDE_GRAPHIC_SIZE;
const HEADER = 128, LANES = 456, LEAN = 36, GAP = 6;
/** Height of the seam at the left side of a lane. It rises to 60% of this at the right side. */
const SEAM = 240;
const MARGIN = 40;

/** Width of a word in Sora, in em, on the wide side. Checked against the font for every species, ability and item. */
export const wordWidth = (word: string) => [...word].reduce((sum, letter) =>
  sum + (letter > "\u2e7f" ? 1.05 : /[mwMWOQG@%]/.test(letter) ? 1.02 : /[ijlI1.,:;'’()\- ]/.test(letter) ? 0.44 : /[A-Z]/.test(letter) ? 0.82 : 0.68), 0);

/** The largest size up to `size` at which no word is wider than the lane, so that no word is broken. */
const fit = (text: string, width: number, size: number) =>
  Math.max(13, Math.min(size, Math.floor(width / Math.max(...text.split(/\s+/).map(wordWidth), 0.1))));

/** At most two lines, for a header of a fixed height. */
const titleSize = (title: string) => {
  const length = latinLength(title);
  return length <= 22 ? 54 : length <= 28 ? 44 : length <= 58 ? 38 : 28;
};

// `display: block` is what makes the renderer cut a text after so many lines.
const lines = (lineClamp: number) => ({ display: "block", lineClamp, overflow: "hidden", wordBreak: "break-word" }) as const;

const fontFile = (name: string) => readFile(join(process.cwd(), "src/lib/sharing/fonts", name));
let fonts: Promise<{ name: string; data: Buffer; weight: 600 | 800 }[]> | undefined;
/** The font of the site. The renderer has only a regular weight of its own. */
export const loadFonts = () => (fonts ??= Promise.all([
  fontFile("Sora-SemiBold.ttf").then((data) => ({ name: "Sora", data, weight: 600 as const })),
  fontFile("Sora-ExtraBold.ttf").then((data) => ({ name: "Sora", data, weight: 800 as const })),
]).catch((err) => {
  fonts = undefined;
  throw err;
}));

/** One leaning lane in its type colour and the seam behind the art, as on the saved team card. */
function LaneField({ types, left, width, first, last }: { types: readonly string[]; left: number; width: number; first: boolean; last: boolean }) {
  const field = typeField(types);
  const leftAt = (y: number) => (first ? left : left + LEAN * (1 - y / LANES));
  const rightAt = (y: number) => left + width + (last ? LEAN : LEAN * (1 - y / LANES));
  // Where the seam meets a side of the lane. Each round comes closer, three are exact to the pixel.
  const seamAt = (side: (y: number) => number) => {
    let y = SEAM;
    for (let round = 0; round < 3; round++) y = SEAM * (1 - (0.4 * (side(y) - left)) / (width + LEAN));
    return `${side(y)},${y}`;
  };
  return (
    <>
      <polygon fill={field.ground} points={`${leftAt(0)},0 ${rightAt(0)},0 ${rightAt(LANES)},${LANES} ${left},${LANES}`} />
      <polygon fill={field.seam} points={`${leftAt(0)},0 ${rightAt(0)},0 ${seamAt(rightAt)} ${seamAt(leftAt)}`} />
    </>
  );
}

/** The icon of an item on a white disc, cut from the sheet. Nothing without the sheet or for an unknown item. */
function Icon({ item, sheet, size }: { item: string; sheet: OgSheet | null; size: number }) {
  const at = sheet && itemIconPosition(item);
  if (!at) return null;
  const scale = size / ITEM_ICON_SIZE;
  return (
    <div style={{ display: "flex", position: "relative", flexShrink: 0, overflow: "hidden", width: size, height: size, borderRadius: size / 2, background: "#FFFFFF" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sheet.src} alt="" width={sheet.width * scale} height={sheet.height * scale} style={{ position: "absolute", left: -at.x * scale, top: -at.y * scale }} />
    </div>
  );
}

function LaneText({ mon, left, width, large, sprite, sheet }: { mon: TeamCardMember; left: number; width: number; large: boolean; sprite: string | null; sheet: OgSheet | null }) {
  const art = large ? 244 : 232;
  const iconSize = large ? 42 : 36;
  const small = large ? 25 : 21;
  // The lane leans, so the text keeps inside both its sides over its whole height.
  const textLeft = LEAN / 2 + 8;
  const textWidth = width - textLeft - 3;
  const besideIcon = textWidth - iconSize - 7;
  const icon = mon.item ? Icon({ item: mon.item, sheet, size: iconSize }) : null;
  // A stone such as Kangaskhanite is too long to stand beside its icon, so it goes below it.
  const stacked = !!mon.item && !!icon && fit(mon.item, besideIcon, small) < small - 3;
  return (
    <div style={{ position: "absolute", left, top: 0, width: width + LEAN, height: LANES, display: "flex", color: typeField(mon.types).ink }}>
      {sprite && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={sprite} alt={mon.name} width={art} height={art} style={{ position: "absolute", left: (width + LEAN - art) / 2, top: 247 - art, objectFit: "contain" }} />
      )}
      <div style={{ position: "absolute", left: textLeft, top: 254, width: textWidth + 4, display: "flex", flexDirection: "column" }}>
        <div style={{ ...lines(3), fontWeight: 800, lineHeight: 1.12, letterSpacing: "-0.01em", fontSize: fit(mon.name, textWidth, large ? 34 : 27) }}>{mon.name}</div>
        {mon.ability && <div style={{ ...lines(2), marginTop: 5, lineHeight: 1.15, fontSize: fit(mon.ability, textWidth, small) }}>{mon.ability}</div>}
        {mon.item && (
          <div style={{ display: "flex", flexDirection: stacked ? "column" : "row", alignItems: stacked ? "flex-start" : "center", gap: stacked ? 3 : 7, marginTop: 8 }}>
            {icon}
            <div style={{ ...lines(2), width: icon && !stacked ? besideIcon + 4 : textWidth + 4, lineHeight: 1.12, fontSize: fit(mon.item, icon && !stacked ? besideIcon : textWidth, small) }}>{mon.item}</div>
          </div>
        )}
      </div>
    </div>
  );
}

type OgSheet = { src: string; width: number; height: number };

async function itemSheet(): Promise<OgSheet | null> {
  const src = await resolveOgPng(ITEM_ICON_SHEET);
  if (!src) return null;
  const header = Buffer.from(src.slice(src.indexOf(",") + 1, src.indexOf(",") + 41), "base64");
  return { src, width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

/**
 * The link preview of a report (X, Discord): the saved team card (`TeamCardExport`), laid out for 1200x630 with
 * larger text, because X shows it at less than half its size. Both take their content from `team-card.ts`.
 */
export async function renderLinkPreview(data: Record<string, unknown>, cacheControl: string): Promise<ImageResponse> {
  const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string).trim() : "");
  const regulation = (data.tags as { regulation?: string } | null | undefined)?.regulation;
  const placement = text("placement");
  const { title, credits } = teamCardHeader({ teamName: text("teamName"), playerName: text("creatorName"), tournamentName: text("tournamentName") });
  const team = teamCardMembers({
    pokemon: analyzeTeam(parseShowdownPaste(publicPaste(data))).pokemon,
    regulation,
    hideItems: applyPrivateFieldRedaction(data).redactedFields.includes("item"),
  });

  const [sprites, sheet, loadedFonts] = await Promise.all([
    Promise.all(team.map((mon) => resolveOgSprite(mon.species))),
    team.some((mon) => mon.item) ? itemSheet() : null,
    loadFonts(),
  ]);

  const count = Math.max(team.length, 1);
  const step = (WIDTH - LEAN / 2) / count;
  const width = step - GAP;
  const badge = { ...lines(1), maxWidth: 300, padding: "9px 18px", borderRadius: 11 } as const;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: CARD_COLORS.ground, color: CARD_COLORS.ink, fontFamily: "Sora", fontWeight: 600 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 28, height: HEADER, padding: `0 ${MARGIN}px`, overflow: "hidden" }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
            <div style={{ ...lines(2), fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.12, fontSize: titleSize(title) }}>{title}</div>
            {credits && <div style={{ ...lines(1), marginTop: 4, color: CARD_COLORS.quiet, fontSize: 22, lineHeight: 1.25 }}>{credits}</div>}
          </div>
          {(placement || regulation) && (
            <div style={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 12, fontSize: 24, lineHeight: 1.2 }}>
              {placement && <div style={{ ...badge, background: CARD_COLORS.rose, color: "#FFFFFF" }}>{placement}</div>}
              {regulation && <div style={{ ...badge, border: `2px solid ${CARD_COLORS.ink}` }}>{regulation}</div>}
            </div>
          )}
        </div>
        <div style={{ position: "relative", display: "flex", width: WIDTH, height: LANES, overflow: "hidden" }}>
          <svg width={WIDTH} height={LANES} viewBox={`0 0 ${WIDTH} ${LANES}`} style={{ position: "absolute", left: 0, top: 0 }}>
            {Array.from({ length: count }, (_, i) => LaneField({ types: team[i]?.types ?? [], left: i * step, width, first: i === 0, last: i === count - 1 }))}
          </svg>
          {team.map((mon, i) => LaneText({ mon, left: i * step, width, large: count <= 4, sprite: sprites[i], sheet }))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: HEIGHT - HEADER - LANES, padding: `0 ${MARGIN}px`, fontSize: 19 }}>
          <div style={{ display: "flex", fontWeight: 800 }}>VGC Team Report</div>
          <div style={{ display: "flex", color: CARD_COLORS.quiet }}>pokemonvgcteamreport.com</div>
        </div>
      </div>
    ),
    { ...WIDE_GRAPHIC_SIZE, fonts: loadedFonts, headers: { "Cache-Control": cacheControl } },
  );
}
