"use client";

import { useRef, useState } from "react";
import { getHtml2Canvas } from "@/lib/dynamic-imports/html2canvas";
import { FallbackSprite } from "@/components/report/FallbackSprite";

interface TeamCardExportProps {
  teamName: string;
  playerName?: string;
  tournamentName?: string;
  teamSpecies: string[]; // max 6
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

const CARD_BACKGROUND = "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)";

/**
 * Team-card sprite. Goes through `FallbackSprite` with `proxied` so every URL
 * in the fallback chain is served as `/api/sprite?u=…` — the same-origin proxy
 * html2canvas capture needs (`useCORS: true` forces `crossorigin="anonymous"`,
 * which Showdown's CDN does not answer). A hand-rolled `<img>` here previously
 * requested `/api/sprite?species=…`, a parameter that route never supported,
 * so every sprite 400'd and the exported card came out with six broken images.
 */
function CardSprite({ species, preview = false }: { species: string; preview?: boolean }) {
  return (
    <FallbackSprite
      species={species}
      size={preview ? 48 : 88}
      className={preview ? "size-12 object-contain" : "[image-rendering:pixelated]"}
      alt={species}
      crossOrigin="anonymous"
      proxied
    />
  );
}

export function TeamCardExport({
  teamName,
  playerName,
  tournamentName,
  teamSpecies,
  format,
  onExported,
  compact = false,
}: TeamCardExportProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (!cardRef.current || exporting) return;
    setExportError(null);
    setExporting(true);
    try {
      const html2canvas = await getHtml2Canvas();
      const canvas = await html2canvas(cardRef.current, {
        useCORS: true,
        scale: 2,
        backgroundColor: null,
      });
      const link = document.createElement("a");
      link.download = `${teamName.toLowerCase().replace(/\s+/g, "-")}-team-card.png`;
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
        className="absolute -left-[9999px] top-0 w-[600px] h-[338px] rounded-2xl overflow-hidden"
        style={{
          background: CARD_BACKGROUND,
        }}
        aria-hidden="true"
      >
        {/* Header */}
        <div className="px-8 pt-6 pb-3">
          <div
            style={{
              color: "rgba(255,255,255,0.5)",
              fontSize: "10px",
              textTransform: "uppercase",
              letterSpacing: "0.2em",
              fontWeight: 700,
            }}
          >
            VGC Team Report
          </div>
          {playerName && (
            <div
              style={{
                color: "#fff",
                fontSize: "20px",
                fontWeight: 800,
                marginTop: "2px",
              }}
            >
              {playerName}
            </div>
          )}
          {tournamentName && (
            <div
              style={{
                color: "rgba(255,255,255,0.7)",
                fontSize: "14px",
                marginTop: "2px",
              }}
            >
              {tournamentName}
            </div>
          )}
          {format && (
            <div
              style={{
                display: "inline-block",
                marginTop: "6px",
                padding: "2px 8px",
                borderRadius: "9999px",
                background: "rgba(255,255,255,0.1)",
                color: "rgba(255,255,255,0.8)",
                fontSize: "10px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.1em",
              }}
            >
              {format}
            </div>
          )}
        </div>

        {/* Pokémon sprites */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            padding: "8px 24px",
          }}
        >
          {teamSpecies.slice(0, 6).map((species, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <CardSprite species={species} />
              <span
                style={{
                  color: "rgba(255,255,255,0.7)",
                  fontSize: "9px",
                  fontWeight: 700,
                  textTransform: "capitalize",
                  textAlign: "center",
                  lineHeight: 1.2,
                  maxWidth: "80px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {species.replace(/-/g, " ")}
              </span>
            </div>
          ))}
        </div>

        {/* Footer watermark */}
        <div
          style={{
            position: "absolute",
            bottom: "12px",
            right: "20px",
            color: "rgba(255,255,255,0.3)",
            fontSize: "9px",
            fontWeight: 500,
          }}
        >
          pokemonvgcteamreport.com
        </div>
      </div>
      )}

      {/* Compact preview: the card's content laid out for the screen, not a scaled
          copy of the 600px picture. Scaled down, its 9px names were 4px. */}
      {compact && (
        <div
          role="group"
          className="rounded-2xl p-4 text-xs text-white/70"
          style={{ background: CARD_BACKGROUND }}
          aria-label={`${teamName} team card preview`}
        >
          <div className="font-bold uppercase tracking-wider">VGC Team Report</div>
          {playerName && (
            <div className="text-base font-extrabold text-white wrap-anywhere">{playerName}</div>
          )}
          {tournamentName && <div className="text-sm wrap-anywhere">{tournamentName}</div>}
          {format && <div className="font-bold uppercase">{format}</div>}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {teamSpecies.slice(0, 6).map((species, i) => (
              <div key={i} className="flex min-w-0 flex-col items-center gap-1">
                <CardSprite species={species} preview />
                <span className="max-w-full text-center font-bold capitalize wrap-break-word">
                  {species.replace(/-/g, " ")}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-right">pokemonvgcteamreport.com</div>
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
