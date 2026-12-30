"use client";
import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { useTranslation } from "@/lib/i18n";
import { useIsPrintMode } from "@/components/ui/print-context";
import type { CalcEntry, CalcCategory } from "@/hooks/useDamageCalcs";
export const CATEGORY_CONFIG = {
  offensive: {
    label: "Offensive",
    icon: "\u2694\uFE0F",
    borderClass: "border-red-400/25",
    bgClass: "bg-red-500/8",
    presentBgClass: "presenting:bg-red-500/12",
    tagBg: "bg-red-500/15",
    tagText: "text-danger",
    iconColor: "text-danger",
    bulletColor: "text-danger",
  },
  defensive: {
    label: "Defensive",
    icon: "\uD83D\uDEE1\uFE0F",
    borderClass: "border-emerald-400/25",
    bgClass: "bg-emerald-500/8",
    presentBgClass: "presenting:bg-emerald-500/12",
    tagBg: "bg-emerald-500/15",
    tagText: "text-success",
    iconColor: "text-success",
    bulletColor: "text-success",
  },
  speed: {
    label: "Speed Tier",
    icon: "\u26A1",
    borderClass: "border-amber-400/25",
    bgClass: "bg-amber-500/8",
    presentBgClass: "presenting:bg-amber-500/12",
    tagBg: "bg-amber-500/15",
    tagText: "text-warning",
    iconColor: "text-warning",
    bulletColor: "text-warning",
  },
} as const;

type CategoryCfg = typeof CATEGORY_CONFIG[CalcCategory];

function EditableCalcEntry({
  entry,
  cfg,
  isReadOnly,
  onRemove,
  onEdit,
  categories,
}: {
  entry: CalcEntry;
  cfg: CategoryCfg;
  isReadOnly: boolean;
  onRemove: () => void;
  onEdit?: (updates: Partial<CalcEntry>) => void;
  categories: CalcCategory[];
}) {
  const { t } = useTranslation();
  const catLabelMap: Record<string, string> = {
    "Offensive": t.offensive,
    "Defensive": t.defensive,
    "Speed Tier": t.speedTier,
  };
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(entry.text);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.selectionStart = inputRef.current.value.length;
    }
  }, [editing]);

  // The field is as tall as its text, also after the text wraps or the window gets narrower.
  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!editing || !field) return;
    const fit = () => {
      field.style.height = "auto";
      field.style.height = `${field.scrollHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [editing, editText]);

  const commitEdit = () => {
    const trimmed = editText.trim();
    if (trimmed && trimmed !== entry.text) {
      onEdit?.({ text: trimmed });
    }
    setEditing(false);
  };

  return (
    <div
      className={`print-keep-together group flex flex-wrap items-start gap-x-3 gap-y-2 sm:flex-nowrap px-3 py-3 sm:px-4 print:py-1 ${cfg.bgClass} ${cfg.presentBgClass} border ${cfg.borderClass} rounded-lg transition-all hover:shadow-sm presenting:px-6`}
    >
      <span className={`${cfg.bulletColor} text-sm mt-px flex-shrink-0 presenting:text-base`}>&#9656;</span>
      {editing && !isReadOnly ? (
        <textarea
          ref={inputRef}
          value={editText}
          onChange={(e) => setEditText(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commitEdit(); }
            if (e.key === "Escape") { setEditText(entry.text); setEditing(false); }
          }}
          className="min-w-0 flex-1 text-base text-text-primary leading-relaxed bg-transparent border-none resize-none overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1 focus-visible:ring-offset-surface rounded-lg"
          rows={1}
          spellCheck={false}
        />
      ) : (
        <span
          className={`min-w-0 flex-1 text-base print:text-sm text-text-primary leading-relaxed ${!isReadOnly ? "cursor-text" : ""}`}
          onClick={() => {
            if (!isReadOnly && onEdit) {
              setEditText(entry.text);
              setEditing(true);
            }
          }}
        >
          {entry.text}
        </span>
      )}
      {!isReadOnly && (
        <div
          className="flex items-center gap-1 shrink-0 self-start max-sm:w-full max-sm:justify-end"
          role="group"
          aria-label={t.changeCategory}
        >
          {/* Always-visible segmented category switcher */}
          {onEdit && (
            <div className="flex items-center gap-1 rounded-lg bg-surface-alt/60 border border-border p-1">
              {categories.map((cat) => {
                const catCfg = CATEGORY_CONFIG[cat];
                const isActive = entry.category === cat;
                const label = catLabelMap[catCfg.label] ?? catCfg.label;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      if (!isActive) onEdit({ category: cat });
                    }}
                    aria-label={`${t.changeCategory}: ${label}`}
                    aria-pressed={isActive}
                    title={label}
                    className={`inline-flex items-center justify-center h-11 w-11 sm:h-9 sm:w-9 rounded-lg text-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface ${
                      isActive
                        ? `${catCfg.tagBg} ${catCfg.tagText} border ${catCfg.borderClass} shadow-sm`
                        : "text-text-tertiary hover:text-text-primary hover:bg-surface active:scale-95"
                    }`}
                  >
                    <span aria-hidden>{catCfg.icon}</span>
                    {isActive && <span className="sr-only"> (current)</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Divider */}
          <div className="mx-1 h-6 w-px bg-border" aria-hidden />

          {/* Delete */}
          <button
            type="button"
            onClick={onRemove}
            aria-label={t.removeCalc}
            title={t.removeCalc}
            className="inline-flex items-center justify-center h-11 w-11 sm:h-9 sm:w-9 rounded-lg text-text-tertiary hover:text-danger hover:bg-red-500/10 active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-1 focus-visible:ring-offset-surface"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M6 6l8 8M14 6l-8 8" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

export function CollapsibleCalcGroup({
  cfg,
  entries,
  globalCalcs,
  isReadOnly,
  onRemoveCalc,
  onEditCalc,
  categories,
  translatedLabel,
}: {
  cfg: CategoryCfg;
  entries: CalcEntry[];
  globalCalcs: CalcEntry[];
  isReadOnly: boolean;
  onRemoveCalc: (index: number) => void;
  onEditCalc?: (index: number, updates: Partial<CalcEntry>) => void;
  categories: CalcCategory[];
  translatedLabel: string;
}) {
  const isPrint = useIsPrintMode();
  // Open for everyone: a reader or an audience must see the calcs without a tap.
  const [isOpen, setIsOpen] = useState(true);
  // Print always shows every calc, also in a group that was closed.
  const effectiveOpen = isPrint || isOpen;

  return (
    <div>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={effectiveOpen}
        className="flex min-h-11 items-center gap-2 w-full mb-1 print:min-h-0 group/header cursor-pointer print:break-after-avoid"
      >
        <span className="text-sm">{cfg.icon}</span>
        <span className={`text-xs font-semibold ${cfg.tagText}`}>
          {translatedLabel}
        </span>
        <span className={`text-xs font-semibold ${cfg.tagText}`}>
          ({entries.length})
        </span>
        <span className={`flex-1 h-px ${cfg.tagBg}`} />
        <svg
          className={`w-3.5 h-3.5 ${cfg.tagText} opacity-50 group-hover/header:opacity-100 transition-all duration-200 ${effectiveOpen ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div
        className={`print-split grid transition-all duration-200 ease-in-out ${effectiveOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="print-split overflow-hidden print:overflow-visible">
        <div className="flex flex-col gap-2 pt-1 print:pt-0">
          {entries.map((entry) => {
            const globalIndex = globalCalcs.indexOf(entry);
            return (
              <EditableCalcEntry
                key={globalIndex}
                entry={entry}
                cfg={cfg}
                isReadOnly={isReadOnly}
                onRemove={() => onRemoveCalc(globalIndex)}
                onEdit={onEditCalc ? (updates) => onEditCalc(globalIndex, updates) : undefined}
                categories={categories}
              />
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}


