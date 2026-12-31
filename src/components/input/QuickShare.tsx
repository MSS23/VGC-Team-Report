"use client";
import { useState } from "react";
import { usePostHog } from "@/components/providers/PostHogProvider";
import { copyText } from "@/lib/utils/copy-text";

/** Makes a 30-day guest link. `source="editor"` is the share dialog, which has its own heading and expiry note. */
export function QuickShare({ paste, source = "home" }: { paste: string; source?: "home" | "editor" }) {
  const inEditor = source === "editor";
  const posthog = usePostHog();
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [submittedPaste, setSubmittedPaste] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  async function create() {
    setBusy(true); setError(""); setUrl(""); setCopied(false);
    try {
      const response = await fetch("/api/quick-share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paste }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create a guest link.");
      setUrl(new URL(data.url, window.location.origin).href);
      setSubmittedPaste(paste);
      posthog?.capture("quick_share_created", { source });
    } catch (error) { setError(error instanceof Error ? error.message : "Could not create a guest link."); }
    finally { setBusy(false); }
  }
  async function copyLink() {
    const done = await copyText(url);
    setCopied(done);
    setError(done ? "" : "Could not copy automatically. Select the link to copy it.");
  }
  const disabled = busy || !paste.trim() || /^https?:/i.test(paste.trim());
  const ready = !!url && submittedPaste === paste;
  return <section aria-label="Guest quick share" className={inEditor ? "text-left" : "border-t border-border pt-4 text-left"}>
    {!inEditor && <><p className="text-base font-bold text-text-primary">Share a paste without an account</p>
    <p className="mt-1 text-base leading-relaxed text-text-secondary">Anyone with the link can view it. It expires after 30 days unless you save it to an account.</p></>}
    {!(inEditor && ready) && <button type="button" onClick={() => void create()} disabled={disabled} title={disabled && !busy ? "Paste a Showdown team above first" : undefined} className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed ${inEditor ? "w-full bg-accent text-accent-foreground hover:brightness-110 transition-[filter]" : "mt-3 border border-border bg-surface text-text-primary hover:bg-surface-alt transition-colors"}`}>{busy ? "Creating guest link…" : inEditor ? "Create 30-day link" : "Quick share without signing in"}</button>}
    {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    {ready && <div className={`space-y-2 ${inEditor ? "" : "mt-3"}`} aria-live="polite"><p className="text-sm font-semibold text-text-primary">Your guest link is ready.</p><a href={url} className="inline-flex min-h-11 items-center break-all text-sm underline underline-offset-4">{url}</a><div className="flex flex-wrap items-center gap-3"><button type="button" onClick={() => void copyLink()} className={`min-h-11 cursor-pointer rounded-lg px-4 text-sm font-semibold ${inEditor ? "bg-accent text-accent-foreground hover:brightness-110" : "border border-border hover:bg-surface-alt"}`}>{copied ? "Copied" : "Copy link"}</button><a href={url} className="inline-flex min-h-11 items-center text-sm font-semibold underline">Open report and save to your account</a></div></div>}
  </section>;
}
