"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { PhotoImportResult, PhotoWarning } from "@/lib/import/team-photo/types";
import { readStorage, removeStorage, writeStorage } from "@/lib/utils/safe-storage";

/** Written only when the user ticks "Remember on this device". */
const KEY_STORAGE = "vgc-gemini-key";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_EDGE = 1600;

const KIND_LABEL: Record<PhotoWarning["kind"], string> = {
  unknown: "Not recognized",
  "low-confidence": "Hard to read",
  corrected: "Changed",
  missing: "Missing",
};

const RING = "focus-visible:ring-2 focus-visible:ring-accent";
const SECONDARY_BUTTON = `min-h-11 rounded-lg border border-border px-4 font-semibold text-text-primary cursor-pointer hover:bg-surface-alt ${RING}`;

/** JPEG, PNG or WebP by the first bytes; the file's own type can say anything. */
async function isSupportedImage(file: File): Promise<boolean> {
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  return head.startsWith("\xff\xd8\xff") || head.startsWith("\x89PNG\r\n\x1a\n") || /^RIFF[^]{4}WEBP/.test(head);
}

/** Shrink to at most 1600 px on the long edge and re-encode as JPEG. */
async function toSmallJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode failed"))), "image/jpeg", 0.85),
    );
  } finally {
    bitmap.close();
  }
}

export function TeamPhotoImport({ onImport }: { onImport: (paste: string) => void }) {
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PhotoImportResult | null>(null);
  const [paste, setPaste] = useState("");
  const request = useRef<AbortController | null>(null);
  const keyInput = useRef<HTMLInputElement>(null);
  const remember = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  function saveKey(event: FormEvent) {
    event.preventDefault();
    const key = keyInput.current?.value.trim() ?? "";
    if (!key) return;
    if (remember.current?.checked) writeStorage(KEY_STORAGE, key);
    else removeStorage(KEY_STORAGE);
    // Saving swaps the form for the photo picker; move focus there so it is not lost.
    flushSync(() => {
      setApiKey(key);
      setShowKey(false);
      setError("");
    });
    photoInput.current?.focus();
  }

  function stopReading() {
    request.current?.abort();
    setBusy(false);
    setError("");
  }

  function forgetKey() {
    stopReading();
    removeStorage(KEY_STORAGE);
    // This mounts a new key form, so Remember starts unticked again.
    flushSync(() => setApiKey(""));
    keyInput.current?.focus();
  }

  function cancel() {
    stopReading();
    setResult(null);
    photoInput.current?.focus();
  }

  async function readPhoto(file: File) {
    stopReading();
    setResult(null);
    const { signal } = (request.current = new AbortController());
    const fail = (message: string) => {
      if (signal.aborted) return; // A newer photo, Cancel or Forget key owns the state now.
      setError(message);
      setBusy(false);
    };
    if (file.size > MAX_FILE_BYTES) return fail("That image is too large. The limit is 10 MB.");
    setBusy(true);

    let image: Blob;
    try {
      if (!(await isSupportedImage(file))) return fail("Use a JPEG, PNG or WebP image.");
      image = await toSmallJpeg(file);
    } catch {
      return fail("Could not open that image. Try a screenshot.");
    }

    try {
      // Loaded on use: the dex data must stay out of the home page's first load.
      const [{ readTeamPhoto, TeamPhotoError }, { photoTeamToPaste }] = await Promise.all([
        import("@/lib/import/team-photo/gemini"),
        import("@/lib/import/team-photo/validate"),
      ]);
      if (signal.aborted) return;
      try {
        const team = await readTeamPhoto(image, apiKey, signal);
        if (signal.aborted) return;
        if (team.length === 0) return fail("No Pokémon team was found in that photo. Try one that shows the whole team screen.");
        const checked = photoTeamToPaste(team);
        setResult(checked);
        setPaste(checked.paste);
        setBusy(false);
      } catch (error) {
        if (!(error instanceof TeamPhotoError)) throw error;
        fail(error.message);
      }
    } catch {
      fail("Something went wrong reading that photo. Try again.");
    }
  }

  return (
    <details
      className="mx-auto my-6 w-full max-w-3xl rounded-xl border border-border bg-surface p-4"
      // A remembered key is read only once the user opens this section.
      onToggle={() => { if (!apiKey) setApiKey(readStorage(KEY_STORAGE) ?? ""); }}
    >
      <summary className={`min-h-11 cursor-pointer py-2 text-base font-semibold text-text-primary ${RING}`}>Import from a photo</summary>
      <div className="mt-4 space-y-4">
        <p className="text-base text-text-secondary">Use a screenshot or photo of a Pokémon Champions team screen, or a printed team sheet.</p>

        {!apiKey ? (
          <form onSubmit={saveKey} className="space-y-3">
            <h3 className="text-base font-semibold text-text-primary">Add your Gemini API key</h3>
            <p id="gemini-key-note" className="text-base text-text-secondary">
              Google Gemini reads the photo, using your own key. Your key and photo go straight from this browser to Google, never to our server. Google&apos;s own terms and limits apply.
            </p>
            <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-accent underline ${RING}`}>Get a free key from Google AI Studio (opens in a new tab)</a>
            <label htmlFor="gemini-key" className="block text-sm text-text-secondary">Gemini API key</label>
            <div className="flex gap-2">
              {/* No value prop: React would copy the key into an HTML attribute. No name: a form can never put it in a URL. */}
              <input
                ref={keyInput}
                id="gemini-key"
                type={showKey ? "text" : "password"}
                required
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="gemini-key-note"
                data-clarity-mask="true"
                className={`ph-no-capture min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-base text-text-primary ${RING}`}
              />
              <button type="button" aria-controls="gemini-key" onClick={() => setShowKey(!showKey)} className={`shrink-0 ${SECONDARY_BUTTON}`}>{showKey ? "Hide key" : "Show key"}</button>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm text-text-primary cursor-pointer">
              <input ref={remember} type="checkbox" className={`size-5 shrink-0 accent-accent ${RING}`} />
              <span>Remember on this device. Leave this off on a shared computer.</span>
            </label>
            <button type="submit" className={SECONDARY_BUTTON}>Save key</button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-text-primary">Your Gemini key is ready.</p>
              <button type="button" onClick={forgetKey} className={SECONDARY_BUTTON}>Forget key</button>
            </div>
            <div>
              <input
                ref={photoInput}
                id="team-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-describedby="team-photo-note"
                className="peer sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = ""; // Lets the same photo be chosen again.
                  if (file) void readPhoto(file);
                }}
              />
              <label htmlFor="team-photo" className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold text-text-primary cursor-pointer hover:bg-surface-alt peer-focus-visible:ring-2 peer-focus-visible:ring-accent">Choose a team photo</label>
              <p id="team-photo-note" className="mt-2 text-base text-text-secondary">Your photo goes straight from this browser to Google Gemini. We never receive or store it.</p>
            </div>
          </>
        )}

        <p role="status" className={busy || result ? "text-sm text-text-primary" : "sr-only"}>
          {busy
            ? "Reading your photo… This can take up to 30 seconds."
            : result
              ? `Found ${result.pokemonCount} Pokémon. Check the team below, then use it.`
              : ""}
        </p>
        {error && <p role="alert" className="border-l-2 border-danger pl-3 text-sm text-text-primary">{error}</p>}
        {result && (
          <>
            {result.warnings.length > 0 && (
              <section aria-labelledby="team-photo-checks" className="border-l-2 border-warning pl-3">
                <h3 id="team-photo-checks" className="text-sm font-semibold text-text-primary">Check these before you import ({result.warnings.length})</h3>
                <ul className="mt-2 space-y-2 text-sm text-text-secondary">
                  {result.warnings.map((warning, i) => (
                    <li key={i} className="break-words">
                      <strong className="text-text-primary">{KIND_LABEL[warning.kind]} · {warning.pokemon ?? "Whole team"}:</strong> {warning.message}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <label htmlFor="team-photo-paste" className="block space-y-2 text-sm text-text-secondary">
              <span>Team from your photo (you can edit it). The EVs line holds Stat Points.</span>
              <textarea id="team-photo-paste" value={paste} onChange={(event) => setPaste(event.target.value)} rows={14} spellCheck={false} className={`w-full rounded-lg border border-border bg-surface p-3 font-mono text-base text-text-primary ${RING}`} />
            </label>
          </>
        )}
        {(busy || result) && (
          <div className="flex flex-wrap gap-3">
            {result && <button type="button" disabled={!paste.trim()} onClick={() => onImport(paste)} className={`min-h-11 rounded-lg bg-text-primary px-4 py-2 font-bold text-background cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 ${RING} focus-visible:ring-offset-2`}>Use this team</button>}
            <button type="button" onClick={cancel} className={SECONDARY_BUTTON}>Cancel</button>
          </div>
        )}
      </div>
    </details>
  );
}
