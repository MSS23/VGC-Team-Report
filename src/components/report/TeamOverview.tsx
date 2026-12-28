"use client";

import { useState, useRef, useEffect, useCallback, useMemo, memo } from "react";
// QRCode loaded dynamically — only needed when rental code is present
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import type { SpriteConfig } from "@/lib/types/sprites";
import { CopyShowdownButton } from "./CopyShowdownButton";
import { PokemonCard } from "./PokemonCard";
import { TeamStats } from "./TeamStats";
import { useTranslation } from "@/lib/i18n";
import { ARCHETYPES, REGULATIONS, EVENT_TYPES, isChampionsFormat } from "@/lib/data/tags";
import type { ReportTags } from "@/lib/data/tags";
import { FieldDiffHighlight } from "./TeamReport";
import { encodeSectionKey } from "@/lib/utils/version-diff";
import { hapticMedium, hapticSuccess } from "@/lib/utils/haptics";
import { detectImportSource } from "@/lib/utils/multi-import";
import { fetchTeamLink } from "@/lib/utils/team-links";
import { validateChampionsTeam, type LegalityResult, type LegalityIssue } from "@/lib/validation/champions-legality";

/** Wraps a card with tap and long-press gestures. Tap navigates instantly on touch; long-press (500ms hold) also navigates + haptic. */
function LongPressWrapper({
  onLongPress,
  onTap,
  children,
  className,
  draggable,
  onDragStart,
  onDragEnd,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  ariaLabel,
}: {
  onLongPress?: () => void;
  onTap?: () => void;
  children: React.ReactNode;
  className?: string;
  draggable?: boolean;
  onDragStart?: React.DragEventHandler;
  onDragEnd?: React.DragEventHandler;
  onDragEnter?: React.DragEventHandler;
  onDragLeave?: React.DragEventHandler;
  onDragOver?: React.DragEventHandler;
  onDrop?: React.DragEventHandler;
  ariaLabel?: string;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelled = useRef(false);
  const didLongPress = useRef(false);
  const handledTouchTap = useRef(false);
  const [pressed, setPressed] = useState(false);

  const start = useCallback(() => {
    cancelled.current = false;
    didLongPress.current = false;
    setPressed(true);
    if (!onLongPress) return;
    timer.current = setTimeout(() => {
      if (!cancelled.current) {
        didLongPress.current = true;
        hapticMedium();
        onLongPress();
      }
    }, 500);
  }, [onLongPress]);

  const move = useCallback(() => {
    cancelled.current = true;
    setPressed(false);
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const end = useCallback((e: React.TouchEvent) => {
    if (timer.current) clearTimeout(timer.current);
    setPressed(false);
    // Quick tap (not moved, not long-pressed) → navigate
    if (!cancelled.current && !didLongPress.current && onTap) {
      const target = e.target as HTMLElement;
      // Don't navigate if tapping an interactive child element
      if (!target.closest('button, input, textarea, a, [role="button"], [contenteditable]')) {
        handledTouchTap.current = true;
        onTap();
      }
    }
  }, [onTap]);

  return (
    <div
      data-slide-navigation-ignore={onTap ? "true" : undefined}
      role={onTap ? "button" : undefined}
      tabIndex={onTap ? 0 : undefined}
      aria-label={onTap ? ariaLabel : undefined}
      className={`${className ?? ""} ${pressed ? "scale-[0.97] opacity-80" : ""} transition-transform duration-100`}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onTouchStart={start}
      onTouchEnd={end}
      onTouchMove={move}
      onClick={(e) => {
        // Mobile browsers emit a synthetic click after touchend. Suppress it
        // so one tap never launches two slide transitions.
        if (handledTouchTap.current) {
          handledTouchTap.current = false;
          return;
        }
        // Desktop click fallback — touch devices use onTap above
        if (onTap && !(e.target as HTMLElement).closest('button, input, textarea, a, [role="button"], [contenteditable]')) {
          onTap();
        }
      }}
      onKeyDown={(e) => {
        if (!onTap || e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onTap();
        }
      }}
    >
      {children}
    </div>
  );
}

/** Compact inline panel for re-importing a team from a URL or paste */
function UpdateTeamPanel({ onUpdatePaste }: { onUpdatePaste: (paste: string) => void }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setError("");

    const source = detectImportSource(trimmed);
    if (source === "pokepaste" || source === "pokebin") {
      setLoading(true);
      try {
        const result = await fetchTeamLink(trimmed);
        if (!result.paste) {
          setError("Could not fetch team from URL");
          setLoading(false);
          return;
        }
        hapticSuccess();
        onUpdatePaste(result.paste);
        setInput("");
        setOpen(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch — check the URL");
      }
      setLoading(false);
    } else if (source === "showdown") {
      hapticSuccess();
      onUpdatePaste(trimmed);
      setInput("");
      setOpen(false);
    } else {
      setError("Paste a Showdown export, or a PokePaste or PokeBin URL");
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-11 items-center gap-1.5 px-3 py-2 text-xs font-bold text-text-tertiary hover:text-accent border border-border-subtle hover:border-accent/30 rounded-lg transition-all cursor-pointer"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="16 16 12 12 8 16" />
          <line x1="12" y1="12" x2="12" y2="21" />
          <path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3" />
        </svg>
        Update Team
      </button>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-xl p-3 sm:p-4 flex flex-col gap-2 animate-fade-in">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-text-tertiary">Update Team</span>
        <button type="button" aria-label="Close team update" onClick={() => { setOpen(false); setError(""); }} className="min-h-11 min-w-11 rounded-lg text-text-tertiary hover:bg-surface-alt hover:text-text-primary text-sm cursor-pointer">&#10005;</button>
      </div>
      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        aria-label="Updated team paste, or PokePaste or PokeBin URL"
        placeholder={"Paste a PokePaste or PokeBin URL, or a Showdown export...\n\npokepast.es/abc123\n\nOr paste the full Showdown text"}
        className="w-full min-h-[4rem] sm:min-h-[5rem] p-2.5 bg-surface-alt border border-border-subtle rounded-lg text-xs sm:text-sm text-text-primary placeholder:text-text-tertiary/50 resize-y focus:outline-none focus:ring-2 focus:ring-accent/30 leading-relaxed"
        spellCheck={false}
        autoFocus
      />
      {error && <p className="text-xs text-red-400 font-medium">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!input.trim() || loading}
          className="min-h-11 px-3 py-2 text-xs font-bold bg-accent text-accent-foreground rounded-lg hover:bg-accent/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          {loading ? "Fetching..." : "Apply"}
        </button>
        <span className="text-[10px] text-text-tertiary">This will replace all Pokemon and reset calcs/notes</span>
      </div>
    </div>
  );
}

// ── Legality Badge ──────────────────────────────────────────────────────────

function LegalityBadge({ result }: { result: LegalityResult }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const errors = result.issues.filter((i) => i.severity === "error");
  const warnings = result.issues.filter((i) => i.severity === "warning");
  const infos = result.issues.filter((i) => i.severity === "info");

  if (result.legal && errors.length === 0 && warnings.length === 0) {
    // Legal with only info — show green badge, clickable for details
    return (
      <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/20 transition-colors"
        >
          &#10003; Legal
        </button>
        {open && infos.length > 0 && (
          <div className="absolute top-full left-0 mt-1.5 z-50 w-72 rounded-lg border border-border bg-surface shadow-lg p-3 space-y-2">
            {infos.map((issue, i) => (
              <div key={i} className="text-xs flex items-start gap-1.5">
                <span className="text-blue-500 shrink-0 mt-px">&#9432;</span>
                <span className="text-text-secondary">{issue.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Has issues
  const issueCount = errors.length + warnings.length;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`text-[11px] font-bold px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
          errors.length > 0
            ? "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 hover:bg-red-500/20"
            : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20"
        }`}
      >
        {errors.length > 0 ? "\u2716" : "\u26A0"} {issueCount} {issueCount === 1 ? "issue" : "issues"}
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1.5 z-50 w-80 rounded-lg border border-border bg-surface shadow-lg p-3 space-y-2 max-h-64 overflow-y-auto">
          {errors.map((issue, i) => (
            <LegalityIssueRow key={`e${i}`} issue={issue} />
          ))}
          {warnings.map((issue, i) => (
            <LegalityIssueRow key={`w${i}`} issue={issue} />
          ))}
          {infos.map((issue, i) => (
            <LegalityIssueRow key={`i${i}`} issue={issue} />
          ))}
        </div>
      )}
    </div>
  );
}

function LegalityIssueRow({ issue }: { issue: LegalityIssue }) {
  const icon = issue.severity === "error" ? "\u2716" : issue.severity === "warning" ? "\u26A0" : "\u2139";
  const color = issue.severity === "error" ? "text-red-500" : issue.severity === "warning" ? "text-amber-500" : "text-blue-500";
  return (
    <div className="text-xs flex items-start gap-1.5">
      <span className={`${color} shrink-0 mt-px`}>{icon}</span>
      <span className="text-text-secondary">{issue.message}</span>
    </div>
  );
}

interface TeamOverviewProps {
  pokemon: AnalyzedPokemon[];
  creatorMode: boolean;
  speciesKeys: string[];
  roles: Record<string, string>;
  onRoleChange: (speciesKey: string, text: string) => void;
  summary: string;
  onSummaryChange: (text: string) => void;
  teamName?: string;
  onTeamNameChange?: (text: string) => void;
  tournamentName?: string;
  onTournamentNameChange?: (text: string) => void;
  placement?: string;
  onPlacementChange?: (text: string) => void;
  record?: string;
  onRecordChange?: (text: string) => void;
  rentalCode?: string;
  onRentalCodeChange?: (text: string) => void;
  creatorName?: string;
  onCreatorNameChange?: (text: string) => void;
  mvpIndex?: number | null;
  onMvpIndexChange?: (index: number | null) => void;
  tags?: ReportTags;
  onTagsChange?: (tags: ReportTags) => void;
  isReadOnly: boolean;
  getSpriteConfig?: (key: string) => SpriteConfig;
  onReorderPokemon?: (fromIndex: number, toIndex: number) => void;
  /** Long-press a Pokemon card to navigate to its detail slide (mobile gesture) */
  onPokemonLongPress?: (index: number) => void;
  /** Re-import a team from a new paste/URL — replaces the entire team */
  onUpdatePaste?: (paste: string) => void;
  /** Inline replace one Pokemon by index — drives the per-card pencil → search picker */
  onReplacePokemon?: (index: number, newSpecies: string) => void;
  megaStates?: Record<number, boolean>;
  onToggleMega?: (index: number) => void;
  /** Tiered publishing (VGC-142) — owner-only privacy toggles. */
  privateFields?: string[];
  onPrivateFieldsChange?: (fields: string[]) => void;
  /** Fields the server stripped for this viewer; kept out of the Showdown copy. */
  redactedFields?: string[];
}

function TeamOverviewBase({
  pokemon,
  creatorMode,
  speciesKeys,
  roles,
  onRoleChange,
  summary,
  onSummaryChange,
  teamName,
  onTeamNameChange,
  tournamentName,
  onTournamentNameChange,
  placement,
  onPlacementChange,
  record,
  onRecordChange,
  rentalCode,
  onRentalCodeChange,
  creatorName,
  onCreatorNameChange,
  mvpIndex,
  onMvpIndexChange,
  tags,
  onTagsChange,
  isReadOnly,
  getSpriteConfig,
  onReorderPokemon,
  onPokemonLongPress,
  onUpdatePaste,
  onReplacePokemon,
  megaStates,
  onToggleMega,
  privateFields,
  onPrivateFieldsChange,
  redactedFields,
}: TeamOverviewProps) {
  const { t } = useTranslation();
  const hasTournamentInfo = !!(teamName || tournamentName || placement || record);
  const hasCreatorInfo = !!creatorName;

  // Champions legality validation — runs for every Champions reg (M-A/B/C/D)
  const legality = useMemo(() => {
    if (!isChampionsFormat(tags?.regulation)) return null;
    return validateChampionsTeam(
      pokemon.map((p) => p.parsed),
      tags?.regulation === "Reg M-D" || tags?.regulation === "Reg M-C" || tags?.regulation === "Reg M-B"
        ? tags.regulation
        : "Reg M-A",
    );
  }, [tags?.regulation, pokemon]);
  const [rentalCopied, setRentalCopied] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const dragCounter = useRef(0);
  const canDrag = !isReadOnly && !!onReorderPokemon;

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!rentalCode) { setQrDataUrl(null); return; }
    import("qrcode").then(QRCode =>
      QRCode.default.toDataURL(rentalCode, { width: 80, margin: 1, color: { dark: "#000000", light: "#ffffff" } })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(null))
    ).catch(() => setQrDataUrl(null));
  }, [rentalCode]);

  const copyRentalCode = () => {
    if (!rentalCode) return;
    navigator.clipboard.writeText(rentalCode);
    setRentalCopied(true);
    setTimeout(() => setRentalCopied(false), 2000);
  };

  // Pokemon grid and stats, rendered at the top while editing (the team is the
  // "aha", the form comes after) and in their usual place when reading.
  const teamGrid = (
      <div data-walkthrough="pokemon-grid" className={`stagger-children grid gap-2.5 sm:gap-5 creator:gap-6 ${
        creatorMode
          ? "grid-cols-1 sm:grid-cols-2"
          : "grid-cols-2 sm:grid-cols-2 lg:grid-cols-3"
      }`}>
        {pokemon.map((mon, i) => {
          const sc = getSpriteConfig?.(speciesKeys[i]);
          const isDragging = dragIndex === i;
          const isDragOver = dragOverIndex === i && dragIndex !== i;
          return (
            <LongPressWrapper
              key={`${mon.parsed.species}-${i}`}
              onLongPress={onPokemonLongPress ? () => onPokemonLongPress(i) : undefined}
              onTap={onPokemonLongPress ? () => onPokemonLongPress(i) : undefined}
              ariaLabel={`Open ${mon.parsed.species} details`}
              draggable={canDrag}
              onDragStart={(e: React.DragEvent) => {
                setDragIndex(i);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(i));
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
                dragCounter.current = 0;
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                dragCounter.current++;
                setDragOverIndex(i);
              }}
              onDragLeave={() => {
                dragCounter.current--;
                if (dragCounter.current <= 0) {
                  setDragOverIndex(null);
                  dragCounter.current = 0;
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragIndex ?? parseInt(e.dataTransfer.getData("text/plain"), 10);
                if (!isNaN(from) && from !== i) {
                  onReorderPokemon?.(from, i);
                }
                setDragIndex(null);
                setDragOverIndex(null);
                dragCounter.current = 0;
              }}
              className={`transition-all duration-200 rounded-2xl ${
                canDrag ? "cursor-grab active:cursor-grabbing" : onPokemonLongPress ? "cursor-pointer" : ""
              } ${isDragging ? "opacity-40 scale-95" : ""} ${
                isDragOver ? "ring-2 ring-accent ring-offset-2 ring-offset-background scale-[1.02]" : ""
              }`}
            >
              <FieldDiffHighlight
                field={[
                  encodeSectionKey({ kind: "pokemon", index: i }),
                  encodeSectionKey({ kind: "roles", speciesKey: speciesKeys[i] }),
                ]}
                label="Updated"
              >
              <PokemonCard
                pokemon={mon}
                creatorMode={creatorMode}
                role={roles[speciesKeys[i]] ?? ""}
                onRoleChange={(text) => onRoleChange(speciesKeys[i], text)}
                isReadOnly={isReadOnly}
                isMvp={mvpIndex === i}
                onToggleMvp={() => onMvpIndexChange?.(mvpIndex === i ? null : i)}
                shiny={sc?.shiny}
                animated={sc?.animated}
                isMega={megaStates?.[i]}
                onToggleMega={onToggleMega ? () => onToggleMega(i) : undefined}
                regulation={tags?.regulation}
                onReplaceSpecies={onReplacePokemon ? (next) => onReplacePokemon(i, next) : undefined}
                priority={i === 0}
              />
              </FieldDiffHighlight>
            </LongPressWrapper>
          );
        })}
      </div>
  );
  const teamStats = (
      <div className={isReadOnly ? "mb-1 sm:mb-4" : ""}>
        <TeamStats pokemon={pokemon} regulation={tags?.regulation} />
      </div>
  );

  return (
    <div className="flex flex-col gap-3 sm:gap-6 animate-fade-in">
      {isReadOnly && !teamName && (
        <h1 className="sr-only">
          {tournamentName || pokemon.map((entry) => entry.parsed.species).join(" / ") || "VGC Team Report"}
        </h1>
      )}
      {!isReadOnly && (
        <>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-text-tertiary">Your team</p>
              <h1 className="mt-1 text-xl sm:text-2xl font-extrabold tracking-tight text-text-primary">{teamName || "Untitled team report"}</h1>
            </div>
            {teamStats}
          </div>
          {teamGrid}
        </>
      )}
      {/* Tournament Context */}
      {isReadOnly ? (
        (hasTournamentInfo || rentalCode || hasCreatorInfo) && (
          <FieldDiffHighlight field={["teamName", "tournamentName", "placement", "record", "rentalCode", "creatorName", "tags"]} label="Info changed">
          <div className="flex flex-col gap-2 px-1">
            {/* The TEAM is the subject. teamName leads as H1; if it's missing
                the team is still the page identity (the Pokemon grid below) —
                we never promote a tournament name into the headline slot. */}
            {teamName && (
              <h1 className="text-2xl sm:text-4xl font-black text-text-primary tracking-tight leading-tight presenting:text-5xl">
                {teamName}
              </h1>
            )}
            {/* Tournament result — attached metadata ABOUT the team, not the
                report's headline. Framed per-result so the same team could
                carry multiple results over time. Styled as muted chips. */}
            {(tournamentName || placement || record) && (
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-text-secondary">
                {placement && (
                  <span className="text-xs font-extrabold text-accent bg-accent-surface px-2.5 py-1 rounded-md border border-accent/20 tracking-wide">
                    {placement}
                  </span>
                )}
                {tournamentName && (
                  <span className="inline-flex items-baseline gap-1 text-xs sm:text-sm font-medium text-text-secondary">
                    <span className="text-text-tertiary">Used at</span>
                    <span className="font-bold text-text-primary">{tournamentName}</span>
                  </span>
                )}
                {record && (
                  <span className="text-xs text-text-tertiary font-semibold">({record})</span>
                )}
              </div>
            )}
            {rentalCode && (
              <div className="flex items-center gap-3 self-start">
                <button
                  onClick={copyRentalCode}
                  className="flex items-center gap-2 px-3 py-1.5 bg-surface border-2 border-border rounded-lg hover:bg-surface-alt hover:border-accent/30 transition-all"
                  title={t.copyRentalCode}
                >
                  <span className="text-sm font-[family-name:var(--font-mono)] font-extrabold text-text-primary tracking-widest">
                    {rentalCode}
                  </span>
                  <span className={`text-xs font-semibold transition-colors duration-200 ${rentalCopied ? "text-emerald-500" : "text-text-tertiary"}`}>
                    {rentalCopied ? "\u2713 " + t.copied : t.copy}
                  </span>
                </button>
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for rental code ${rentalCode}`}
                    width={64}
                    height={64}
                    className="rounded-lg border border-border shadow-sm"
                  />
                )}
              </div>
            )}
            {creatorName && (
              <p className="text-sm text-text-secondary font-medium">
                {t.by} <span className="text-text-primary font-bold">{creatorName}</span>
              </p>
            )}
            {(tags && (tags.archetype?.length || tags.regulation || tags.eventType)) || legality ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {tags?.regulation && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border inline-flex items-center gap-1 ${
                      tags.regulationAutoDetected
                        ? "border-blue-500/20 border-dashed"
                        : "border-blue-500/20"
                    }`}
                    title={tags.regulationAutoDetected
                      ? "Auto-detected from team composition — not confirmed by the creator"
                      : undefined}
                  >
                    {tags.regulationAutoDetected && (
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M9.663 17h4.673M12 3v1M3 12h1M20 12h1M5.636 5.636l.707.707M17.657 17.657l.707.707" />
                        <circle cx="12" cy="12" r="4" />
                      </svg>
                    )}
                    {tags.regulation}
                    {tags.regulationAutoDetected && (
                      <span className="text-[10px] font-semibold opacity-70 uppercase tracking-wide">auto</span>
                    )}
                  </span>
                )}
                {legality && <LegalityBadge result={legality} />}
                {tags?.eventType && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                    {tags.eventType}
                  </span>
                )}
                {tags?.archetype?.map((a) => (
                  <span key={a} className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-accent/10 text-accent border border-accent/20">
                    {a}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          </FieldDiffHighlight>
        )
      ) : (
        <FieldDiffHighlight field={["teamName", "tournamentName", "placement", "record", "rentalCode", "creatorName", "tags"]} label="Info changed">
        <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
          <h2 className="text-sm font-bold text-text-primary mb-4" data-walkthrough="tournament-info">
            Team details
          </h2>
          <div className="mb-2">
            <input
              type="text"
              value={teamName ?? ""}
              onChange={(e) => onTeamNameChange?.(e.target.value)}
              placeholder={t.teamNamePlaceholder}
              aria-label={t.teamNamePlaceholder}
              maxLength={80}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-surface border-2 border-border rounded-lg text-base sm:text-lg font-extrabold text-text-primary placeholder:text-text-tertiary placeholder:font-medium focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow tracking-tight"
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-3">
            <input
              type="text"
              value={tournamentName ?? ""}
              onChange={(e) => onTournamentNameChange?.(e.target.value)}
              placeholder={t.eventNamePlaceholder}
              aria-label={t.eventNamePlaceholder}
              className="w-full sm:flex-1 sm:min-w-[180px] px-3 sm:px-4 py-2 sm:py-2.5 bg-surface border-2 border-border rounded-lg text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:flex sm:gap-3 sm:w-auto">
              <input
                type="text"
                value={placement ?? ""}
                onChange={(e) => onPlacementChange?.(e.target.value)}
                placeholder={t.placementPlaceholder}
                aria-label={t.placementPlaceholder}
                className="w-full sm:w-[140px] px-3 sm:px-4 py-2 sm:py-2.5 bg-surface border-2 border-border rounded-lg text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
              />
              <input
                type="text"
                value={record ?? ""}
                onChange={(e) => onRecordChange?.(e.target.value)}
                placeholder={t.recordPlaceholder}
                aria-label={t.recordPlaceholder}
                className="w-full sm:w-[120px] px-3 sm:px-4 py-2 sm:py-2.5 bg-surface border-2 border-border rounded-lg text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
              />
              <input
                type="text"
                value={rentalCode ?? ""}
                onChange={(e) => onRentalCodeChange?.(e.target.value.toUpperCase())}
                placeholder={t.rentalPlaceholder}
                aria-label={t.rentalPlaceholder}
                maxLength={20}
                className="w-full sm:flex-none sm:w-[160px] px-3 sm:px-4 py-2 sm:py-2.5 bg-surface border-2 border-border rounded-lg text-sm font-[family-name:var(--font-mono)] font-bold text-text-primary placeholder:text-text-tertiary placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow tracking-widest"
              />
            </div>
            <input
              type="text"
              value={creatorName ?? ""}
              onChange={(e) => onCreatorNameChange?.(e.target.value)}
              placeholder={t.creatorNamePlaceholder}
              aria-label={t.creatorNamePlaceholder}
              className="w-full sm:flex-1 sm:min-w-[200px] px-3 sm:px-4 py-2 sm:py-2.5 bg-surface border-2 border-border rounded-lg text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
            />
          </div>

          {/* Tags */}
          <div className="mt-3 flex flex-col gap-2">
            <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-text-tertiary">Tags</h4>
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
              <select
                aria-label="Tournament regulation"
                value={tags?.regulation ?? ""}
                onChange={(e) => onTagsChange?.({
                  ...(tags ?? {}),
                  regulation: e.target.value || undefined,
                  // Manual pick overrides auto-detection — flip the flag off
                  // so the UI stops calling this a machine guess.
                  regulationAutoDetected: false,
                })}
                className="w-full sm:w-[140px] px-3 py-2 bg-surface border-2 border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
              >
                <option value="">Regulation</option>
                {REGULATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select
                aria-label="Event type"
                value={tags?.eventType ?? ""}
                onChange={(e) => onTagsChange?.({ ...(tags ?? {}), eventType: e.target.value || undefined })}
                className="w-full sm:w-[160px] px-3 py-2 bg-surface border-2 border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
              >
                <option value="">Event Type</option>
                {EVENT_TYPES.map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ARCHETYPES.map((a) => {
                const active = tags?.archetype?.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => {
                      const current = tags?.archetype ?? [];
                      const next = active ? current.filter((x) => x !== a) : [...current, a];
                      onTagsChange?.({ ...(tags ?? {}), archetype: next.length > 0 ? next : undefined });
                    }}
                    className={`max-sm:min-h-11 text-xs font-semibold px-2.5 py-1 rounded-md border transition-all ${
                      active
                        ? "bg-accent text-accent-foreground border-accent shadow-sm shadow-accent/20"
                        : "bg-surface-alt/50 text-text-secondary border-border hover:border-accent/30 hover:text-accent"
                    }`}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        </FieldDiffHighlight>
      )}

      <CopyShowdownButton pokemon={pokemon.map((p) => p.parsed)} redactedFields={redactedFields} />

      {/* Team Summary */}
      {tags?.tournamentUrl && /^https:\/\/limitlessvgc\.com\/tournaments\/\d+$/.test(tags.tournamentUrl) && (
        <aside className="rounded-xl border border-border bg-surface p-4 text-sm text-text-secondary">
          <a href={tags.tournamentUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{tournamentName || "Tournament result"} on Limitless</a>
          <p>{[tags.tournamentDate, tags.tournamentRegion, tags.tournamentPlayers ? `${tags.tournamentPlayers} players` : ""].filter(Boolean).join(" · ")}</p>
        </aside>
      )}
      <FieldDiffHighlight field="teamSummary" label="Summary changed">
      <div>
        <h3 className="text-[10px] sm:text-sm font-extrabold uppercase tracking-widest text-text-tertiary mb-1 sm:mb-3 presenting:text-base presenting:mb-4" data-walkthrough="team-summary">
          {t.teamSummary}
        </h3>
        {isReadOnly ? (
          summary ? (
            <div className="relative">
              <div
                className={`w-full p-3 sm:p-6 bg-surface border border-border rounded-xl text-sm sm:text-lg text-text-primary whitespace-pre-wrap leading-relaxed shadow-sm presenting:text-xl presenting:leading-9 presenting:p-8 presenting:bg-surface-alt presenting:border-border-subtle presenting:tracking-wide ${
                  !summaryExpanded && summary.length > 200 ? "sm:min-h-[8rem] max-h-24 sm:max-h-none overflow-hidden" : "sm:min-h-[8rem]"
                }`}
              >
                {summary}
              </div>
              {/* Show more/less toggle — mobile only, for long summaries */}
              {summary.length > 200 && (
                <button
                  type="button"
                  onClick={() => setSummaryExpanded(!summaryExpanded)}
                  className={`sm:hidden w-full text-center py-2 text-xs font-bold text-accent active:scale-[0.97] transition-all ${
                    !summaryExpanded ? "-mt-8 relative z-10 bg-gradient-to-t from-surface via-surface/95 to-transparent pt-6 rounded-b-xl border-x border-b border-border" : "mt-1"
                  }`}
                >
                  {summaryExpanded ? "Show less" : "Show more"}
                </button>
              )}
            </div>
          ) : (
            <div className="w-full p-5 sm:p-6 bg-surface-alt/50 border border-border-subtle rounded-xl text-base text-text-tertiary italic font-medium presenting:text-lg presenting:p-8">
              {t.noTeamSummary}
            </div>
          )
        ) : (
          <textarea
            value={summary}
            onChange={(e) => onSummaryChange(e.target.value)}
            aria-label="Team summary"
            placeholder={t.teamSummaryPlaceholder}
            className="w-full min-h-[4rem] sm:min-h-[8rem] p-3 sm:p-6 bg-surface border-2 border-border rounded-xl text-sm sm:text-lg text-text-primary placeholder:text-text-tertiary resize-y focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent leading-relaxed transition-shadow"
            spellCheck={false}
          />
        )}
      </div>
      </FieldDiffHighlight>

      {isReadOnly && teamStats}

      {/* Update Team (creator mode only) */}
      {creatorMode && !isReadOnly && onUpdatePaste && (
        <UpdateTeamPanel onUpdatePaste={onUpdatePaste} />
      )}

      {/* Visibility controls — owner only. Lets the creator hide spread
          internals from public viewers (VGC-142). Server enforces the
          redaction; this UI just persists the flags onto the share state. */}
      {!isReadOnly && onPrivateFieldsChange && (
        <PrivateFieldsPanel
          value={privateFields ?? []}
          onChange={onPrivateFieldsChange}
        />
      )}

      {isReadOnly && teamGrid}

      {/* App trademark */}
      <div className="text-center pt-4 sm:pt-6 mt-2 border-t border-border-subtle">
        <p className="text-xs text-text-tertiary/60 font-medium">
          {t.builtWith}{" "}
          <a
            href="https://x.com/Manny64Official"
            target="_blank"
            rel="noopener noreferrer"
            className="max-sm:inline-flex max-sm:min-h-11 max-sm:items-center text-text-tertiary/80 hover:text-accent transition-colors font-bold"
          >
            @Manny64Official
          </a>
        </p>
      </div>

    </div>
  );
}

const PRIVATE_FIELD_OPTIONS: { value: string; label: string }[] = [
  { value: "evs", label: "EV / SP spreads" },
  { value: "ivs", label: "IVs" },
  { value: "nature", label: "Nature" },
  { value: "item", label: "Held items" },
];

function PrivateFieldsPanel({
  value,
  onChange,
}: {
  value: string[];
  onChange: (fields: string[]) => void;
}) {
  const set = new Set(value);
  const anyOn = value.length > 0;

  const toggle = (field: string) => {
    const next = new Set(set);
    if (next.has(field)) next.delete(field);
    else next.add(field);
    onChange([...next]);
  };

  return (
    <details className="group rounded-xl border border-border bg-surface px-4 py-3" open={anyOn}>
      <summary className="cursor-pointer flex items-center gap-2 text-sm font-bold text-text-primary">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-text-secondary">
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0110 0v4" />
        </svg>
        <span>Hide fields from public viewers</span>
        {anyOn && (
          <span className="ml-auto text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
            {value.length} hidden
          </span>
        )}
      </summary>
      <div className="mt-3 space-y-2">
        <p className="text-xs text-text-secondary leading-relaxed">
          Anyone you haven&apos;t added as a collaborator will see the public shell — your 6 Pokemon and their moves. Selected fields are stripped server-side before the report is sent.
        </p>
        <div className="flex flex-wrap gap-2">
          {PRIVATE_FIELD_OPTIONS.map((opt) => {
            const on = set.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggle(opt.value)}
                aria-pressed={on}
                className={`inline-flex items-center gap-1.5 max-sm:min-h-11 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer active:scale-[0.97] ${
                  on
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30"
                    : "bg-surface-alt/50 text-text-secondary hover:text-text-primary"
                }`}
              >
                {on && (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                  </svg>
                )}
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </details>
  );
}

// Memoized so edits elsewhere in the report tree do not re-render the whole
// overview slide subtree (Finding 3.13). Relies on stable props/callbacks.
export const TeamOverview = memo(TeamOverviewBase);
