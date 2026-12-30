"use client";

import { useRef, useState } from "react";
import { getHtml2Canvas } from "@/lib/dynamic-imports/html2canvas";
import { FallbackSprite } from "@/components/report/FallbackSprite";
import { ItemIcon } from "@/components/report/ItemIcon";
import { CARD_COLORS, latinLength, teamCardHeader, type TeamCardMember } from "@/lib/utils/team-card";
import { typeField } from "@/lib/utils/type-colors";

interface TeamCardExportProps {
  /** Report title. The tournament or the player stands in for it when there is none. */
  teamName?: string;
  playerName?: string;
  tournamentName?: string;
  placement?: string;
  /** At most six, from `teamCardMembers`. */
  team: TeamCardMember[];
  format?: string;
  onExported?: () => void;
  /**
   * When true, renders only a readable on-screen preview of the team card
   * (no off-screen capture node, no download button). Useful for showing the
   * card at the top of the ShareModal so users see what they're about to share.
   * It has its own layout: the saved picture comes from the capture node only.
   */
  compact?: boolean;
}

const { ground: GROUND, ink: INK, quiet: QUIET, rose: ROSE } = CARD_COLORS;

/** Size of the saved card. Captured at 2x: 1600x900. */
const CARD = { width: 800, height: 450, headerHeight: 122, laneHeight: 288, lean: 24 };

/** Largest title size by length, so that a long one stays on two lines. */
const titleSize = (title: string) => {
  const length = latinLength(title);
  return length <= 24 ? 38 : length <= 32 ? 30 : length <= 60 ? 23 : 18;
};

/**
 * Makes the texts of the header smaller together until it is as high as planned. None goes below 12 px:
 * the header, and the picture with it, grows for a text that is still too long then. Nothing is cut.
 */
function fitHeader(header: HTMLElement) {
  const texts = [...header.querySelectorAll<HTMLElement>("[data-full-size]")];
  for (let scale = 1; scale > 0.25; scale -= 0.04) {
    for (const text of texts) text.style.fontSize = `${Math.max(12, Number(text.dataset.fullSize) * scale)}px`;
    if (header.offsetHeight <= CARD.headerHeight) return;
  }
}

/**
 * Team-card sprite. Goes through `FallbackSprite` with `proxied` so every URL
 * in the fallback chain is served as `/api/sprite?u=…` — the same-origin proxy
 * html2canvas capture needs (`useCORS: true` forces `crossorigin="anonymous"`,
 * which Showdown's CDN does not answer). A hand-rolled `<img>` here previously
 * requested `/api/sprite?species=…`, a parameter that route never supported,
 * so every sprite 400'd and the exported card came out with six broken images.
 */
function CardSprite({ species, size, className }: { species: string; size: number; className: string }) {
  return <FallbackSprite key={species} species={species} size={size} className={className} alt={species} crossOrigin="anonymous" proxied still />;
}

/** One Pokémon of the saved picture: a leaning lane in its type colour. Text stands on the flat colour below the seam. */
function Lane({ mon, left, width, first, last }: { mon: TeamCardMember; left: number; width: number; first: boolean; last: boolean }) {
  const field = typeField(mon.types);
  const { lean } = CARD;
  return (
    <>
      <div style={{ position: "absolute", left, top: 0, width: width + lean, height: "100%", backgroundColor: field.ground, clipPath: `polygon(${first ? 0 : lean}px 0, 100% 0, ${last ? width + lean : width}px 100%, 0 100%)` }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 164, backgroundColor: field.seam, clipPath: "polygon(0 0, 100% 0, 100% 60%, 0 100%)" }} />
      </div>
      <div style={{ position: "absolute", left: left + lean / 2, top: 0, zIndex: 1, width, height: "100%", color: field.ink }}>
        <CardSprite species={mon.species} size={148} className="absolute left-1/2 top-6 size-[148px] max-w-none -translate-x-1/2 object-contain" />
        {/* The space above the text shrinks for a name and an item of two lines each. */}
        <div style={{ display: "flex", flexDirection: "column", height: 280, paddingTop: 172 }}>
          <div style={{ flex: "0 1 14px" }} />
          <div data-lane-text style={{ flexShrink: 0, paddingLeft: 4, width: width - lean / 2 - 2, fontSize: 14, lineHeight: 1.2, textWrap: "balance", overflowWrap: "break-word" }}>
            <div style={{ fontWeight: 700 }}>{mon.name}</div>
            {/* Electromorphosis, the longest word of all abilities, fits a lane only with its letters closer. */}
            {mon.ability && <div data-ability style={{ marginTop: 3, fontSize: 12, fontWeight: 500, letterSpacing: /\S{16}/.test(mon.ability) ? "-0.05em" : undefined }}>{mon.ability}</div>}
            {mon.item && (
              // An item wraps between its words beside the icon. One with a word too long for that goes below the icon.
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 4px", marginTop: 7, fontSize: 12, fontWeight: 600 }}>
                <span className="flex flex-shrink-0 rounded-full bg-white empty:hidden"><ItemIcon item={mon.item} proxied /></span>
                <span style={{ flex: "1 1 min-content", minWidth: 0 }}>{mon.item}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** One Pokémon of the preview: the same leaning lane, as high as its text needs. */
function PreviewLane({ mon, first, last }: { mon: TeamCardMember; first: boolean; last: boolean }) {
  const field = typeField(mon.types);
  return (
    <div className="relative min-w-0 flex-1 pb-3 pl-3 pt-28" style={{ color: field.ink }}>
      {/* 16 px wider than its place: the lean. The first and the last lane fill the corner at the edge. */}
      <div aria-hidden="true" className="absolute inset-y-0 -right-4 left-0" style={{ backgroundColor: field.ground, clipPath: `polygon(${first ? 0 : 16}px 0, 100% 0, ${last ? "100%" : "calc(100% - 16px)"} 100%, 0 100%)` }}>
        <div className="absolute inset-x-0 top-0 h-27" style={{ backgroundColor: field.seam, clipPath: "polygon(0 0, 100% 0, 100% 60%, 0 100%)" }} />
      </div>
      <CardSprite species={mon.species} size={108} className="absolute left-[calc(50%+4px)] top-0.5 z-1 size-27 max-w-none -translate-x-1/2 object-contain" />
      <div className="relative z-1 wrap-break-word">
        <div className="text-sm font-extrabold leading-tight">{mon.name}</div>
        {mon.ability && <div className="mt-0.5 font-medium">{mon.ability}</div>}
        {mon.item && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1 font-semibold leading-tight">
            <span className="flex flex-shrink-0 rounded-full bg-white empty:hidden"><ItemIcon item={mon.item} proxied /></span>
            <span className="min-w-min flex-1">{mon.item}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function TeamCardExport({
  teamName,
  playerName,
  tournamentName,
  placement,
  team,
  format,
  onExported,
  compact = false,
}: TeamCardExportProps) {
  const { title, credits } = teamCardHeader({ teamName, playerName, tournamentName });
  const laneWidth = (CARD.width - CARD.lean / 2) / Math.max(team.length, 1);
  // The preview is narrow: more than three stand in two rows.
  const perRow = team.length > 3 ? Math.ceil(team.length / 2) : 3;
  const rows = [team.slice(0, perRow), team.slice(perRow)].filter((row) => row.length);
  const cardRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (!cardRef.current || exporting) return;
    setExportError(null);
    setExporting(true);
    try {
      const html2canvas = await getHtml2Canvas();
      if (headerRef.current) fitHeader(headerRef.current);
      const canvas = await html2canvas(cardRef.current, {
        useCORS: true,
        scale: 2,
        backgroundColor: null,
      });
      const link = document.createElement("a");
      link.download = `${(teamName || tournamentName || "vgc-team").toLowerCase().replace(/\s+/g, "-")}-team-card.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      onExported?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export failed";
      setExportError(
        msg.toLowerCase().includes("image") || msg.toLowerCase().includes("cors")
          ? "Some sprites failed to load. Try again in a moment."
          : "Export failed. Please try again."
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      {/* Hidden card positioned off-screen for capture (full mode only) */}
      {!compact && (
      <div
        ref={cardRef}
        className="absolute -left-[9999px] top-0 overflow-hidden text-left"
        style={{ width: CARD.width, minHeight: CARD.height, background: GROUND, color: INK }}
        aria-hidden="true"
      >
        <div ref={headerRef} data-card-header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, minHeight: CARD.headerHeight, padding: "8px 32px", overflowWrap: "anywhere" }}>
          <div style={{ minWidth: 0 }}>
            <div data-full-size={titleSize(title)} style={{ fontSize: titleSize(title), lineHeight: 1.15, fontWeight: 800, letterSpacing: "-0.02em" }}>{title}</div>
            {credits && <div data-full-size={15} style={{ marginTop: 4, color: QUIET, fontSize: 15, lineHeight: 1.25, fontWeight: 500 }}>{credits}</div>}
          </div>
          <div data-full-size={14} style={{ display: "flex", flexShrink: 0, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8, maxWidth: 260, fontSize: 14, lineHeight: 1.2, fontWeight: 700 }}>
            {placement && <span style={{ padding: "6px 12px", borderRadius: 8, background: ROSE, color: "#FFFFFF" }}>{placement}</span>}
            {format && <span style={{ padding: "5px 11px", borderRadius: 8, border: `1px solid ${INK}` }}>{format}</span>}
          </div>
        </div>
        <div style={{ position: "relative", height: CARD.laneHeight, overflow: "hidden" }}>
          {/* 4 px apart. The first and the last lane fill the corner at the edge of the picture. */}
          {team.map((mon, i) => (
            <Lane key={i} mon={mon} left={i * laneWidth} width={laneWidth - 4} first={i === 0} last={i === team.length - 1} />
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: CARD.height - CARD.headerHeight - CARD.laneHeight, padding: "0 32px", fontSize: 13 }}>
          <span style={{ fontWeight: 700 }}>VGC Team Report</span>
          <span style={{ color: QUIET, fontWeight: 500 }}>pokemonvgcteamreport.com</span>
        </div>
      </div>
      )}

      {/* Compact preview: the card's content laid out for the screen, not a scaled
          copy of the 800px picture. */}
      {compact && (
        <div
          role="group"
          className="overflow-hidden rounded-xl border border-border text-xs"
          style={{ background: GROUND, color: INK }}
          aria-label={`${title} team card preview`}
        >
          <div className="flex items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="text-xl font-extrabold leading-tight tracking-tight wrap-anywhere">{title}</div>
              {credits && <div className="mt-1 text-sm wrap-anywhere" style={{ color: QUIET }}>{credits}</div>}
            </div>
            <div className="flex max-w-2/5 flex-shrink-0 flex-col items-end gap-1 font-semibold wrap-anywhere">
              {placement && <span className="rounded-lg px-2 py-1 text-white" style={{ background: ROSE }}>{placement}</span>}
              {format && <span className="rounded-lg border border-current px-2 py-1">{format}</span>}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            {rows.map((row, r) => (
              <div key={r} className="flex gap-1 overflow-hidden">
                {row.map((mon, i) => <PreviewLane key={i} mon={mon} first={i === 0} last={i === row.length - 1} />)}
              </div>
            ))}
          </div>
          <div className="px-4 py-2 text-right" style={{ color: QUIET }}>pokemonvgcteamreport.com</div>
        </div>
      )}

      {/* Error message (only relevant when download button is rendered) */}
      {!compact && exportError && (
        <p role="alert" className="text-sm text-danger mb-2 px-1">{exportError}</p>
      )}

      {/* Export button — rendered in-flow (hidden in compact mode) */}
      {!compact && (
      <button
        type="button"
        onClick={handleExport}
        disabled={exporting}
        aria-busy={exporting}
        className="flex items-center gap-3 px-4 py-3 rounded-xl bg-surface-alt border border-border hover:bg-surface-alt/80 hover:border-accent/40 transition-all text-left w-full group cursor-pointer disabled:opacity-60 disabled:cursor-wait"
      >
        <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center flex-shrink-0">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-accent group-hover:scale-110 transition-transform"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18M9 21V9" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
            {exporting ? "Generating…" : "Download Team Card"}
          </div>
          <div className="text-xs text-text-tertiary">
            {exporting ? "Please wait" : "Save as PNG image"}
          </div>
        </div>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-text-tertiary group-hover:text-accent transition-colors flex-shrink-0"
        >
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      </button>
      )}
    </>
  );
}
