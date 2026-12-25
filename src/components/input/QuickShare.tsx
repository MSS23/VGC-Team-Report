"use client";
import { useState } from "react";
import { usePostHog } from "@/components/providers/PostHogProvider";

export function QuickShare({ paste }: { paste: string }) {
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
      posthog?.capture("quick_share_created");
    } catch (error) { setError(error instanceof Error ? error.message : "Could not create a guest link."); }
    finally { setBusy(false); }
  }
  const disabled = busy || !paste.trim() || /^https?:/i.test(paste.trim());
  return <section aria-label="Guest quick share" className="border-t border-border pt-4 text-left">
    <p className="text-sm font-bold text-text-primary">Share a paste without an account</p>
    <p className="mt-1 text-sm leading-relaxed text-text-secondary">Anyone with the link can view it. It expires after 30 days unless you save it to an account.</p>
    <button type="button" onClick={() => void create()} disabled={disabled} title={disabled && !busy ? "Paste a Showdown team above first" : undefined} className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-text-primary hover:bg-surface-alt disabled:opacity-50 disabled:cursor-not-allowed transition-colors">{busy ? "Creating guest link…" : "Quick share without signing in"}</button>
    {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    {url && submittedPaste === paste && <div className="mt-3 space-y-2" aria-live="polite"><p className="text-sm font-semibold text-text-primary">Your guest link is ready.</p><a href={url} className="inline-flex min-h-11 items-center break-all text-sm underline underline-offset-4">{url}</a><div className="flex flex-wrap items-center gap-3"><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setError("Could not copy automatically. Select the link above to copy it."); } }} className="min-h-11 cursor-pointer rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-alt">{copied ? "Copied" : "Copy link"}</button><a href={url} className="inline-flex min-h-11 items-center text-sm font-semibold underline">Open report and save to your account</a></div></div>}
  </section>;
}
