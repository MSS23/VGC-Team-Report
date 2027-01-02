// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ESLint } from "eslint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isSignedIn: false, isLoaded: true }),
  SignInButton: ({ children }: { children: ReactNode }) => children,
  UserButton: () => null,
}));

import { QuickShare } from "@/components/input/QuickShare";
import { Navbar } from "@/components/layout/Navbar";
import { TeamOverview } from "@/components/report/TeamOverview";
import { OTSSheetModal } from "@/components/ui/OTSSheetModal";
import { ShareModal } from "@/components/ui/ShareModal";
import { analyzeTeam } from "@/lib/analysis/analyze-team";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";

const PASTE = "Incineroar @ Sitrus Berry\n- Fake Out";
const { pokemon } = analyzeTeam(parseShowdownPaste(PASTE));
const noop = () => {};
let root: Root;
const unhandled = vi.fn();

const button = (name: RegExp) => {
  const found = [...document.querySelectorAll<HTMLElement>("button, [role=button]")].find((el) => name.test(el.getAttribute("aria-label") ?? "") || name.test(el.textContent ?? ""));
  if (!found) throw new Error(`no button ${name}`);
  return found;
};
const press = (name: RegExp) => act(async () => button(name).click());
const clipboard = (writeText?: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, "clipboard", { value: writeText && { writeText }, configurable: true });

beforeEach(() => {
  process.on("unhandledRejection", unhandled);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: noop, removeEventListener: noop }));
  vi.stubGlobal("fetch", async () => Response.json({ url: "/q/abc" }));
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  Reflect.deleteProperty(navigator, "clipboard");
  vi.unstubAllGlobals();
  await new Promise((resolve) => setTimeout(resolve)); // unhandled rejections are reported after the test's own work
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});

const share = (
  <ShareModal
    publicUrl="https://x.test/s/abcd1234" teamCard={{ pokemon: [] }} teamSpecies={["Incineroar"]} showdownPaste={PASTE} rentalCode="ABC123" viewerMode
    isPublic onTogglePublic={noop} allowComments={false} onToggleComments={noop} onClose={noop}
  />
);
const navbar = (
  <Navbar
    isPresentationStyle={false} isSharedView isEditingUnlocked={false} creatorMode={false} darkMode={false} onDarkModeChange={noop}
    genTheme={"default" as never} onGenThemeChange={noop} warnings={[]} saveFlash={false} shareStatus="idle" shareButtonText="Share"
    onShareClick={noop} onGuestShareClick={noop} onReshare={noop} isOwner={false} onShowShortcuts={noop} onSetCreatorMode={noop} onSetPresentationMode={noop}
    onReset={noop} getTeamPaste={() => PASTE}
  />
);
const overview = (
  <TeamOverview
    pokemon={pokemon} creatorMode={false} speciesKeys={["Incineroar"]} roles={{}} onRoleChange={noop} summary="" onSummaryChange={noop}
    isReadOnly rentalCode="ABC123"
  />
);

// Regression (print gate, Bombadil): the rental code button said "Copied!" when the browser had refused, and the rejection was unhandled.
const BUTTONS: [name: string, ui: ReactNode, copy: RegExp, copied: RegExp, text: RegExp, open?: RegExp][] = [
  ["rental code", overview, /^ABC123/, /Copied!/, /^ABC123$/],
  ["menu paste", navbar, /Copy Paste|Couldn't copy/, /Copied to Clipboard!/, /^Incineroar/, /settings/i],
  ["team sheet text", <OTSSheetModal key="ots" pokemon={pokemon.map((p) => p.parsed)} onClose={noop} />, /Copy text OTS/, /Copied!/, /^Incineroar/],
  ["share link", share, /^Copy link$/, /Copied!/, /\/s\/abcd1234$/],
  ["share for Discord", share, /for Discord/, /Copied for Discord!/, /\/s\/abcd1234$/],
  ["share paste", share, /Showdown paste|Copy.*[Pp]aste/, /Showdown paste copied!/, /^Incineroar/],
  ["share rental code", share, /^Copy rental code$/, /Rental code copied/, /^ABC123$/],
  ["share embed", share, /^Copy embed code$/, /Copied!/, /^<iframe/],
  ["guest link", <QuickShare key="quick" paste={PASTE} />, /^Copy link$/, /Copied/, /\/q\/abc$/, /Quick share/],
];
it.each(BUTTONS)("%s says when nothing was copied, and copies on the next try", async (_name, ui, copy, copied, text, open) => {
  await act(async () => root.render(ui));
  if (open) await press(open);
  const page = () => document.body.textContent!;

  for (const refused of [() => Promise.reject(new DOMException("denied", "NotAllowedError")), undefined]) {
    clipboard(refused);
    await press(copy);
    expect(page()).toMatch(/Couldn't copy|Could not copy/);
    expect(page()).not.toMatch(copied);
  }

  const writeText = vi.fn(async (_text: string) => {});
  clipboard(writeText);
  await press(copy);
  expect(writeText).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(text));
  expect(page()).toMatch(copied);
  expect(page()).not.toMatch(/Couldn't copy|Could not copy/);
});

it("the share dialog does not say that the link was copied when it was not", async () => {
  await act(async () => root.render(
    <ShareModal publicUrl="https://x.test/s/abcd1234" teamCard={{ pokemon: [] }} teamSpecies={[]} linkCopyFailed isPublic={false} onTogglePublic={noop} allowComments={false} onToggleComments={noop} onClose={noop} />,
  ));
  expect(document.body.textContent).toContain("Couldn't copy");
  expect(document.body.textContent).not.toMatch(/copied/i);
});

it("a link-only report stops saying that the link was copied when a second copy is refused", async () => {
  clipboard(() => Promise.reject(new Error("denied")));
  await act(async () => root.render(
    <ShareModal publicUrl="https://x.test/s/abcd1234" teamCard={{ pokemon: [] }} teamSpecies={[]} isPublic={false} isUnlisted onTogglePublic={noop} allowComments={false} onToggleComments={noop} onClose={noop} />,
  ));
  expect(document.body.textContent).toContain("Link copied");
  await press(/^copy( link)?$/i);
  expect(document.body.textContent).toContain("Couldn't copy");
  expect(document.body.textContent).not.toMatch(/copied/i);
});

it("the share dialog announces the latest copy, also while an earlier button still says copied", async () => {
  clipboard(() => Promise.resolve());
  await act(async () => root.render(share));
  const live = () => document.querySelector("[aria-live=polite]")?.textContent;
  await press(/^copy link$/i);
  expect(live()).toBe("Link copied to clipboard");
  await press(/discord/i);
  expect(live()).toBe("Discord message copied to clipboard");
  await press(/^copy link$/i);
  expect(live()).toBe("Link copied to clipboard");
});

const eslint = new ESLint();
const FILES = ["src/components/New.tsx", "src/lib/new.ts", "src/lib/__tests__/new.test.ts", "scripts/new.mjs"];
const COPY = 'import { copyText } from "@/lib/utils/copy-text"; ';
/** Runs the repo's lint on `code` as the body of a click handler. Returns the rules that fail the gate. */
const lintErrors = async (code: string, imports = "") => {
  const source = `${imports}\nexport const run = async (enabled, say) => { ${code}; };\n`;
  const perFile = await Promise.all(FILES.map(async (filePath) => (await eslint.lintText(source, { filePath }))[0].messages));
  return perFile.map((messages) => messages.filter((m) => m.severity === 2).map((m) => m.ruleId ?? m.message));
};

describe("lint", () => {
  it.each([
    "navigator.clipboard.writeText('a')",
    "window.navigator.clipboard?.writeText('a')",
    "navigator['clipboard'].write([])",
    "navigator['clipboard']['write']([])",
    "navigator[`clipboard`][`write`]([])",
    "navigator['clipboard']['writeText']('a')",
    "const { clipboard } = navigator; clipboard.writeText('a')",
    "const { clipboard } = navigator; clipboard.write([])",
    // Review 2: a local name hid the write.
    "const cb = navigator.clipboard; cb.write([])",
    "const { write } = navigator.clipboard; write.call(navigator.clipboard, [])",
    "const { write: w } = navigator.clipboard; w([])",
    "const { writeText: w } = navigator.clipboard; w('a')",
    "Clipboard.prototype.write.call(navigator.clipboard, [])",
    "const send = (clipboard) => clipboard.write([]); say(send)",
    "const { ['write']: w } = navigator.clipboard; w([])",
    "const { ...all } = navigator.clipboard; all.write([])",
    "const { clipboard: cb } = navigator; cb.write([])",
    "const { clipboard: { write } } = navigator; write([])",
    "const { clipboard: cb = null } = navigator; cb.write([])",
    "const a = navigator.clipboard; const b = a; b?.write([])",
    "let cb; cb = navigator.clipboard; cb.write([])",
    "let write; ({ write } = navigator.clipboard); write([])",
    "const cb = enabled ? navigator.clipboard : null; cb?.write([])",
    "(enabled && navigator.clipboard).write([])",
    "navigator.clipboard[enabled]([])",
    "say(navigator.clipboard)",
    "const page = { cb: navigator.clipboard }; page.cb.write([])",
    "const get = () => navigator.clipboard; get().write([])",
    // Review 3: a constant key hid the write.
    "const key = 'clipboard'; navigator[key].write([])",
    "const key = 'clipboard'; const same = key; navigator[same].write([])",
    "const key = `write`; navigator.clipboard[key]([])",
    "const key = 'writeText'; navigator.clipboard[key]('a')",
    "const key = 'write'; const { [key]: w } = navigator.clipboard; w([])",
    "const key = 'clipboard'; const { [key]: cb } = navigator; cb.write([])",
    "let key = 'readText'; if (enabled) key = 'write'; navigator.clipboard[key]([])",
    "let key = 'x'; key = 'clipboard'; navigator[key].write([])",
    "const nav = window.navigator; nav['clip' + enabled].write([])",
  ])("rejects the clipboard write %s", async (code) => {
    for (const errors of await lintErrors(code)) expect(errors).toContainEqual(expect.stringMatching(/^(local\/clipboard|no-restricted-properties)$/));
  }, 60_000); // The first lint loads the whole config.

  it.each([
    "navigator.clipboard.readText()",
    "navigator['clipboard']['readText']()",
    "navigator.clipboard.read()",
    "const cb = navigator.clipboard; say(await cb.readText())",
    "const { clipboard } = navigator; say(await clipboard?.read())",
    "const { readText } = navigator.clipboard; say(await readText.call(navigator.clipboard))",
    "if (navigator.clipboard) say(await navigator.clipboard.readText())",
    "if (!navigator.clipboard?.readText) say('No paste button')",
    "say(typeof navigator.clipboard === 'undefined')",
    // Review 3: a constant key made a read look like a write.
    "const key = 'readText'; await navigator.clipboard[key]()",
    "const key = 'clipboard'; say(await navigator[key].readText())",
    "const key = 'readText'; const { [key]: read } = navigator.clipboard; say(await read.call(navigator.clipboard))",
    "const key = 'language'; say(navigator[key])",
  ])("allows the clipboard read %s", async (code) => {
    expect(await lintErrors(code)).toEqual(FILES.map(() => []));
  });

  it.each([
    ["copyText('a')"],
    ["await copyText('a')"],
    ["void copyText('a')"],
    ["void await copyText('a')"],
    ["copyText('a').then(() => say('Copied'))"],
    ["await copyText('a').then(() => say('Copied'))"],
    ["await copyText('a'), say('Copied')"],
    ["return () => copyText('a')"],
    // Review 2: another name for the helper, or an expression around the call, hid the ignored answer.
    ["await copy('a'); say(true)", 'import { copyText as copy } from "@/lib/utils/copy-text";'],
    ["await copy('a'); say(true)", 'import { copyText as copy } from "../lib/utils/copy-text";'],
    ["await clipboard.copyText('a'); say(true)", 'import * as clipboard from "@/lib/utils/copy-text";'],
    ["await clipboard['copyText']('a'); say(true)", 'import * as clipboard from "@/lib/utils/copy-text";'],
    ["const { copyText: copy } = clipboard; await copy('a')", 'import * as clipboard from "@/lib/utils/copy-text";'],
    ["const { copyText: copy } = await import('@/lib/utils/copy-text'); await copy('a')", " "],
    ["await (await import('@/lib/utils/copy-text')).copyText('a')", " "],
    ["const copy = copyText; await copy('a')"],
    ["say(copyText)"],
    ["await copyText.call(null, 'a')"],
    ["enabled && await copyText('a'); say(true)"],
    ["enabled || await copyText('a')"],
    ["enabled ? await copyText('a') : say(false)"],
    ["!(await copyText('a'))"],
    ["(await copyText('a')) ?? say(false)"],
    ["const ok = await copyText('a'); say(true)"],
    ["const ok = enabled && await copyText('a'); say(true)"],
    ["const ok = await copyText('a'); void ok; say(true)"],
    ["const ok = await copyText('a'); const same = ok; say(true)"],
    ["let ok = false; ok = await copyText('a'); say(true)"],
    ["say(<button onClick={async () => await copyText('a')} />)", undefined, "src/components/New.tsx"],
    // Review 3: a function returned the answer and its caller ignored it.
    ["const copy = async () => await copyText('a'); await copy(); say(true)"],
    ["const copy = async () => { const ok = await copyText('a'); return ok; }; await copy(); say(true)"],
    ["async function copy() { return await copyText('a'); } await copy(); say(true)"],
    ["async function copy() { return await copyText('a'); } if (await copy()) say(true); await copy(); say(true)"],
    ["const copy = async () => await copyText('a'); copy(); say(true)"],
    ["const copy = async () => await copyText('a'); if (copy()) say(true)"],
    ["const copy = async () => await copyText('a'); const again = async () => await copy(); await again(); say(true)"],
    ["const copy = async () => ({ ok: await copyText('a'), url: 'b' }); const { url } = await copy(); say(url)"],
    ["await (async () => await copyText('a'))(); say(true)"],
    ["const copy = async () => await copyText('a'); say(copy)"],
    ["say(async () => await copyText('a'))"],
    ["const copy = { now: async () => await copyText('a') }; await copy.now(); say(true)"],
    ["return await copyText('a')"], // run is exported, and a caller in another file cannot be followed
    ["const copy = async () => await copyText('a'); say(<button onClick={copy} />)", undefined, "src/components/New.tsx"],
    // Review 3: the read came after the answer was replaced.
    ["let ok = await copyText('a'); ok = true; say(ok)"],
    ["let ok = await copyText('a'); say(false); [ok] = [true]; say(ok)"],
    ["let ok = await copyText('a'); if (enabled) ok = true; else ok = false; say(ok)"],
    ["let ok = await copyText('a'); ok = await copyText('b'); say(ok)"],
    ["let ok = false; say(ok); ok = await copyText('a')"],
    ["let ok = await copyText('a'); ok = true; say(() => say(ok))"],
    ["let ok = await copyText('a'); const show = () => say(ok); ok = true; show()"],
    ["let ok = false; const copy = async () => { ok = await copyText('a'); }; await copy(); ok = true; say(ok)"],
    // Review 3: the answer went into an object or array that nobody asks for it.
    ["const result = { ok: await copyText('a') }; say(true)"],
    ["const result = [await copyText('a')]; say(true)"],
    ["const result = { deep: [{ ok: await copyText('a') }] }; say(true)"],
    ["const result = { ok: await copyText('a'), url: 'b' }; say(result.url)"],
    ["const result = { ok: await copyText('a') }; if (result) say(true)"],
    ["const result = { ok: await copyText('a') }; const { url } = { ...result, url: 'b' }; say(url)"],
    ["const result = { ok: await copyText('a') }; result.ok = true; say(result.ok)"],
    ["const result = { ok: false }; result.ok = await copyText('a'); say(true)"],
    ["const [, url] = [await copyText('a'), 'b']; say(url)"],
    ["const result = { ok: await copyText('a') }; const { ok: _, ...rest } = result; say(rest)"],
    ["const all = [await copyText('a')]; all.every(Boolean); say(all.length)"],
    ["const ok = await copyText('a'); const get = () => ok; get(); say(true)"],
    ["const same = (await copyText('a')) === true; say(true)"],
    ["const note = `${await copyText('a')}`; say(true)"],
    ["return 1", 'export { copyText as copy } from "@/lib/utils/copy-text";'],
    ["return 1", 'export * from "@/lib/utils/copy-text";'],
    // Review 4: a log alone let a refused copy show "Copied".
    ["console.log('copy result', await copyText('a')); say(true)"],
    ["const ok = await copyText('a'); console.log(ok); say(true)"],
    ["const ok = await copyText('a'); console.debug(`copied ${ok}`, { ok }); say(true)"],
    ["const ok = await copyText('a'); window.console?.['info'](...[ok]); say(true)"],
    ["copyText('a').then((ok) => console.log(ok)); say(true)"],
    // Review 5: the answer only chose the text of the log.
    ["const ok = await copyText('a'); console.log(ok ? 'copied' : 'failed'); say(true)"],
    ["const ok = await copyText('a'); const message = ok ? 'copied' : 'failed'; console.log(message); say(true)"],
    ["const ok = await copyText('a'); if (!ok) console.error('copy failed'); say(true)"],
    ["const ok = await copyText('a'); if (ok) { console.log('copied'); } else { console.warn('failed'); } say(true)"],
    ["(await copyText('a')) || console.warn('failed'); say(true)"],
    // Review 8: only the analytics got the answer.
    ["const posthog = enabled; const ok = await copyText('a'); posthog?.capture('copy', { success: ok }); say(true)"],
    ["const posthog = enabled; if (await copyText('a')) posthog.capture('copy'); say(true)"],
    // Review 9: only the error report got the answer.
    ["const posthog = enabled; const ok = await copyText('a'); if (!ok) posthog?.captureException(new Error('failed')); say(true)"],
    ["const posthog = enabled; if (!(await copyText('a'))) { const error = new Error('failed'); posthog.captureException(error); console.error(error); } say(true)"],
    // Review 6: the text of the log came from a variable or a call.
    ["console.log(await copyText('a') ? enabled : `failed ${enabled}`); say(true)"],
    ["const ok = await copyText('a'); console.log(ok ? enabled.done : say('failed')); say(true)"],
    ["const ok = await copyText('a'); const message = ok ? enabled : say('failed'); console.log(message); say(true)"],
    ["const ok = await copyText('a'); console.log(ok && 'copied', String(ok), JSON.stringify({ ok })); say(true)"],
  ])("rejects the ignored answer in %s", async (code, imports = COPY, only?: string) => {
    const results = await lintErrors(code, imports);
    for (const [i, errors] of results.entries()) if (!only || FILES[i] === only) expect(errors, FILES[i]).toContain("local/clipboard");
  });

  it.each([
    ["if (await copyText('a')) say(true)"],
    ["say((await copyText('a')) ? 'Copied' : 'Failed')"],
    ["say(await copyText('a'))"],
    ["await copyText('a') && say(true)"],
    ["if (enabled && !(await copyText('a'))) say(false)"],
    ["const ok = await copyText('a'); say(ok)"],
    ["const ok = await copyText('a'); const failed = !ok; if (failed) say(false)"],
    ["let ok = false; if (enabled) ok = await copyText('a'); say(ok)"],
    ["if (await copy('a')) say(true)", 'import { copyText as copy } from "@/lib/utils/copy-text";'],
    ["if (await clipboard.copyText('a')) say(true)", 'import * as clipboard from "@/lib/utils/copy-text";'],
    ["const { copyText } = await import('@/lib/utils/copy-text'); if (await copyText('a')) say(true)", " "],
    // Review 3: the same shapes, with an answer that is used.
    ["const copy = async () => await copyText('a'); if (await copy()) say(true)"],
    ["if (await copy()) say(true); async function copy() { const ok = await copyText('a'); return !ok; }"],
    ["const copy = async () => ({ ok: await copyText('a') }); const { ok } = await copy(); say(ok)"],
    ["const copy = async () => { const ok = await copyText('a'); say(ok); return ok; }; await copy()"],
    ["let ok = await copyText('a'); say(ok); ok = true; say(ok)"],
    ["let ok = await copyText('a'); if (enabled) ok = true; say(ok)"],
    ["let ok = await copyText('a'); ok = ok && enabled; say(ok)"],
    ["let ok = false; for (const text of enabled) { if (ok) say(text); ok = await copyText(text); }"],
    ["let ok = false; try { ok = await copyText('a'); } finally { say(ok); }"],
    ["let ok = false; const show = () => say(ok); ok = await copyText('a'); show()"],
    ["let ok = false; const copy = async () => { ok = await copyText('a'); }; await copy(); say(ok)"],
    ["let ok = false; say(() => say(ok)); say(async () => { ok = await copyText('a'); })"],
    ["const result = { ok: await copyText('a') }; say(result.ok)"],
    ["const result = { ok: await copyText('a') }; say(result)"],
    ["const { ok } = { ok: await copyText('a') }; say(ok)"],
    ["const [ok] = [await copyText('a')]; say(ok)"],
    ["const result = { ok: false }; result.ok = await copyText('a'); say(result.ok)"],
    ["const result = { ok: false }; say(result); result.ok = await copyText('a')"],
    ["say.current = await copyText('a')"],
    ["const all = [await copyText('a'), await copyText('b')]; if (all.every(Boolean)) say(true)"],
    // Review 4: a log beside a real check, and a local `console` that is not the browser's.
    ["const ok = await copyText('a'); console.log(ok); if (ok) say(true)"],
    ["const ok = await copyText('a'); console.log(ok); say(ok)"],
    ["const ok = await copyText('a'); if (!ok) { console.error('copy failed'); return; } say(true)"],
    ["const ok = await copyText('a'); if (ok) say(true); else console.warn('failed')"],
    ["const ok = await copyText('a'); const message = ok ? 'copied' : 'failed'; say(message)"],
    ["const ok = await copyText('a'); ok ? say(true) : console.warn('failed')"],
    ["say(String(await copyText('a')))"],
    ["const posthog = enabled; if (!(await copyText('a'))) { const error = new Error('failed'); posthog.captureException(error); say(error); }"],
    ["const posthog = enabled; const ok = await copyText('a'); posthog?.capture('copy', { success: ok }); say(ok)"],
    ["const posthog = enabled; if (await copyText('a')) { posthog?.capture('copy'); say(true); }"],
    ["const ok = await copyText('a'); const message = ok ? enabled : say('failed'); say(message)"],
    ["const console = { log: say }; console.log(await copyText('a'))"],
    ["const ok = await copyText('a'); say((old) => old && { ...old, ok })"], // useShareUrl.ts
    ["const ok = await copyText('a'); const get = () => ok; if (get()) say(true)"],
    ["const ok = await copyText('a'); function get() { return ok; } if (get()) say(true)"],
  ])("allows the used answer in %s", async (code, imports = COPY) => {
    expect(await lintErrors(code, imports)).toEqual(FILES.map(() => []));
  });
});
