# C5 — Commit review, last 20 commits on `origin/main` (28-12-26)

Window: `4aaa93e … 5a97c95` (`git log --oneline -20 origin/main`). Read-only: no repo file touched except this report. No build, no git state change.

History shape: two release merges (`1542d2d`, `5a97c95`), four swarm-nightly merges (`bd44124`, `652d018`, `3b9d05a`, `a7a7bfb`), four feature-branch merges (`30e2324` import-sources, `39f105e` reg-m-d, `226f9b4` utm-posthog, `f95f8ea` verify-skill) and eight direct commits. The content worth reviewing is concentrated in **`4aaa93e`** (PokeBin/PokePaste import), **`a0b07d8`** (Gemini team-photo import), **`9779a2b`** (Champions roster alignment + EV/SP switching) and **`9667a5f`** (Mega/battle-form preview). Reviewed by risk: legality/validation and share-privacy paths first.

Prior reports read: `.swarm/c5-commit-review-14-12-26.md`, `.swarm/c5-commit-review-23-11-26.md`. Their window (`645263d…062c22c`) does not overlap this one, so almost everything below is NEW. Prior items re-checked are listed under "Prior findings now fixed".

> **Caveat on the working tree.** Other swarm agents are editing files tonight. At the time of writing, `src/lib/validation/champions-legality.ts`, its test, `src/lib/import/team-photo/validate.ts` and `src/lib/sharing/team-graphic-image.tsx` have **uncommitted** modifications. Every finding below is stated against **`origin/main` as shipped**; where tonight's tree already fixes it, that is marked so this is not double-filed.

---

## 1. HIGH — `requiresRegMD` retro-bans eight of the most common held items in Reg M-A/M-B/M-C — `9779a2b` — NEW

**Files:** `src/lib/data/champions-dex.ts:378-387` (`MD_ITEMS`, `requiresRegMD`), applied at `src/lib/validation/champions-legality.ts:205` and `src/lib/analysis/detect-regulation.ts:66`.

```ts
// Items introduced with the December rotation, excluding separately checked Mega Stones.
const MD_ITEMS = new Set([
  "adrenaline orb", "assault vest", "choice band", "choice specs", "flame orb",
  "mirror herb", "toxic orb", "weakness policy",
]);
```

and in the validator:

```ts
if ((megaKey && !dex.has(megaKey)) || (regulation !== "Reg M-D" && requiresRegMD(p.item))) {
  issues.push({ severity: "error", message: `${p.item} is not legal in ${regLabel}`, ... });
}
```

Choice Band, Choice Specs and Assault Vest are three of the most-used items in any VGC-shaped format. This list is a bare hardcoded `Set` with a one-line comment and **no source citation**, in a file whose species data is otherwise cited to four official Pokémon HOME roster URLs (`champions-dex.ts:5-9`). Nothing in the repo corroborates it: there is no other per-reg item table, no test that pins it to a source, and the set lives in the species-dex module rather than beside the Mega Stone legality data it is bolted onto.

**Concrete failure scenario.** A user shared a Champions team in October tagged `Reg M-C` with `Incineroar @ Assault Vest`. `TeamOverview.tsx:389-397` passes the **stored** `tags.regulation` straight into `validateChampionsTeam`, so when they or anyone else reopens that share today the legality panel shows a hard red `Assault Vest is not legal in Reg M-C`. No migration, no "this item rotated in" wording, and the team was legal when it was built. Every stored M-A/M-B/M-C report holding any of the eight items is affected. New pastes mostly escape it because `teamFitsDex` (`detect-regulation.ts:66`) now refuses M-A/B/C for those items and the detector falls through to M-D — which is itself a second symptom: a genuine Reg M-A team with a Choice Band is now auto-labelled **Reg M-D**.

The commit's own test diff is the tell: `makeTeam()`'s fixture items had to be rewritten from `["…", "Assault Vest", "Clear Amulet", …]` to `["…", "Lum Berry", "Shuca Berry", …]` (`champions-legality.test.ts:25`) just to keep the baseline six-Pokémon team legal in M-A. A data change that invalidates your own happy-path fixture deserves a cited source before it ships.

Smallest fix: cite the roster page the list came from in the comment, add a test that asserts the set against that source the way `champions-dex-reg-md.test.ts` does for species, and downgrade the issue to `severity: "warning"` with "rotated into Champions with M-D" wording for stored pre-M-D reports — a report that was legal when published should not be re-judged as an error.

`conflict_risk: false` for `src/lib/data/champions-dex.ts` and `detect-regulation.ts`; `conflict_risk: true` for `src/lib/validation/champions-legality.ts` (uncommitted edits in tonight's tree).

`TICKET: Champions M-D item list retro-bans Choice Band/Specs/Assault Vest in every stored M-A–M-C report | priority: High | confidence: high`
Files: `src/lib/data/champions-dex.ts`, `src/lib/validation/champions-legality.ts`, `src/lib/analysis/detect-regulation.ts`, `src/lib/data/__tests__/champions-dex-reg-md.test.ts`

---

## 2. HIGH — the roster check and the legality summary now contradict each other on restricted Pokémon — `9779a2b` — NEW (fix in flight tonight)

**Files:** `src/lib/validation/champions-legality.ts:190-199` (new strict check), `:326-331` (unchanged summary), `:1-18` (unchanged header docstring).

`9779a2b` replaced the species check with a strict `dex.has(championsSpeciesKey(...))` and deleted the allowance that let restricted legends through:

```ts
-    const isRestricted = RESTRICTED_BASE_NAMES.has(base);
-    if (!inDex && !isRestricted && !megaInDex) {
+  // A restricted slot never grants eligibility outside the published roster.
+    const key = championsSpeciesKey(p.species, p.ability);
+    if (!dex.has(key)) {
```

**No restricted legendary is in any Champions dex** (verified: zero hits for kyogre/groudon/calyrex/miraidon/koraidon/zacian/rayquaza in `champions-dex.ts`). So every one of the 25 names in `RESTRICTED_BASE_NAMES` now produces a hard error — while, 130 lines later, the same function still pushes the info pill it always did:

```ts
  // Restricted count info (even if legal, useful to know)
  if (restrictedFound.length > 0 && restrictedFound.length <= 2) {
    issues.push({ severity: "info", message: `Restricted Pokemon (${restrictedFound.length}/2): …` });
```

and the file's header still advertises the rule as live: `* - Max 2 restricted Pokemon` (`:6`).

**Concrete failure scenario.** A user pastes a Champions team with one Kyogre. The same panel shows, at once: a red `Kyogre is not available in Champions format (Reg M-D)` and a blue `Restricted Pokemon (1/2): Kyogre` — the second of which tells them a restricted slot is still spare. This is exactly the VGC-428 failure mode (code changed, the surrounding docstring and pill did not), and the commit **shipped a test that blesses both at once**: `champions-legality.test.ts:79-86` was rewritten from `expect(errors).toHaveLength(0)` to `expect(result.legal).toBe(false)` while *keeping* `expect(… "Restricted Pokemon (2/2)")`.

Status: another agent is fixing this in tonight's **uncommitted** tree (the summary text is rewritten and a `restricted Pokemon: summary and verdict agree (VGC-428 regression)` describe block added). **Do not file a duplicate ticket** — verify their change instead, and make sure the header docstring at `:6` and the now-unreachable `restrictedFound.length > 2` branch at `:222` go with it. Whether restricteds *should* be legal is the human ruling VGC-290.

`conflict_risk: true` (`src/lib/validation/champions-legality.ts`, `src/lib/validation/__tests__/champions-legality.test.ts` — both modified uncommitted)

---

## 3. HIGH — base Floette was removed from the roster while Mega Floette is still prerendered, sitemapped and recommended — `9779a2b` — NEW

**Files:** `src/lib/data/champions-dex.ts:168` (`"floette"` deleted, `"floette-eternal"` kept), `src/lib/data/mega-pokemon.ts:549-558` and `:943`, `:1054`, `src/app/champions/[pokemon]/page.tsx:26`.

I enumerated every Mega in `CHAMPIONS_REG_M{A,B,C,D}_MEGAS`, stripped `-mega(-[xyz])?` and checked the base against the matching dex. **Exactly one base is missing, in all four regulations: `floette`.** `9779a2b` deleted it (`-  "floette",`) and the deletion is deliberate — `champions-dex-reg-md.test.ts:82` asserts `expect(dex.has("floette")).toBe(false)`.

What was not updated alongside it:

- `floette-mega` is still in `CHAMPIONS_REG_MA_MEGAS` (`mega-pokemon.ts:943`) with `baseName: "Floette"`, `megaStone: "Floettite"` and the description *"Mega Floette is a legal Mega Evolution in Pokemon Champions Regulation M-A."* (`:549-557`).
- `floette-mega` is in the sprite-ready set (`:1054`), so `generateStaticParams` prerenders `/champions/mega-floette` and the sitemap carries it. These are the SEO-critical pages.
- `speed-tier-form.test.ts:15-20` still asserts `pokemon("Floette", "Floettite")` resolves to `floette-mega`.

The same commit also deleted the `megaInDex` allowance that used to cover this case (`dex.has(\`${key}-mega\`)`), so nothing papers over it any more.

**Concrete failure scenario.** A user lands on `/champions/mega-floette` from search, follows the page's own instruction to run `Floette @ Floettite`, pastes the team, and the report shows `Floette is not available in Champions format (Reg M-D)` — while the Mega Stone check two loops later *passes*, because `floette-mega` is in the dex. One function, two answers about one Pokémon, with a prerendered landing page on the wrong side of it.

Either base Floette belongs back on the roster (if Mega Floette exists, something must hold the stone), or `floette-mega` must leave the Champions Mega sets, the sprite-ready set and the mega guide. Pick one and make the test say which.

`conflict_risk: false` (`champions-dex.ts`, `mega-pokemon.ts`, `src/app/champions/[pokemon]/page.tsx` are not in `.swarm/main-changed-files.md`)

`TICKET: Mega Floette is advertised on a prerendered guide page while base Floette is rejected as off-roster | priority: High | confidence: high`
Files: `src/lib/data/champions-dex.ts`, `src/lib/data/mega-pokemon.ts`, `src/lib/data/__tests__/champions-dex-reg-md.test.ts`

---

## 4. MEDIUM-HIGH — the per-card Mega choice stopped being saved; `toggleMega` is now dead code — `9667a5f` — NEW

**Files:** `src/components/home/HomePageClient.tsx:244-265` and `:1104`, `src/hooks/useTeamMeta.ts:187-203`, `src/hooks/useHomePage.ts:134`, `:832-835`, `src/components/report/FormPreview.tsx:14-25`.

The commit swapped the persisted toggle for ephemeral preview state:

```ts
-          onToggleMega={isReadOnly ? undefined : toggleMega}
+          onToggleMega={previewMega}
```

`previewMega` writes into `const [previews, setPreviews] = useState(new Map<PreviewPokemon, string>())`, and `resolvedMegaStates` layers it over the stored value:

```ts
const choice = previews.get(analysis.pokemon[i]);
out[i] = choice === "mega" || (choice !== "base" && effectiveMega(i));
```

`toggleMega` — the only writer of `meta.megaStates` (`useTeamMeta.ts:199-202`), which **is** part of the persisted meta object (`useTeamMeta.ts:239`) — now has zero call sites in the whole app (grep: definition and re-export only). `hasMegaOverrides` (`useHomePage.ts:134`) is likewise exported and unused.

**Concrete failure scenario.** An author opens their report, flips Kangaskhan to its base form on a card to show the pre-Mega spread, and saves/shares. `meta.megaStates` is never written, so the share payload still says Mega; every viewer — and the author on reload — sees the Mega form. Before `9667a5f` that choice round-tripped. `effectiveMega` still *reads* `megaStates`, so reports saved before this commit keep their stored overrides while no new one can ever be recorded: two cohorts of reports behaving differently with nothing in the UI to explain it.

Two secondary problems in the same change:
- The preview map is keyed by `AnalyzedPokemon` **object identity**. Any re-render that produces a fresh `analysis` object silently drops every preview, including the Mega one, with no state change the user caused.
- `onToggleMega={previewMega}` dropped the `isReadOnly` guard. Defensible for a view-only preview, but it is now the only Mega affordance, so a read-only viewer gets a control the author no longer has in a persistent form.

If ephemeral preview is the intended product behaviour, say so: delete `toggleMega`, `hasMegaOverrides` and the `megaStates` write path, and note in the UI that the form switch is a preview (the EV/SP switch already does exactly this — *"Preview only. Battle stats stay in the report format."*, `ReportUnits.tsx:68`).

`conflict_risk: true` (`src/components/home/HomePageClient.tsx` is in `.swarm/main-changed-files.md`)

`TICKET: Per-card Mega choice is no longer persisted; toggleMega and hasMegaOverrides are dead | priority: High | confidence: high`
Files: `src/components/home/HomePageClient.tsx`, `src/hooks/useTeamMeta.ts`, `src/hooks/useHomePage.ts`, `src/components/report/FormPreview.tsx`

---

## 5. MEDIUM — the Reg G / Reg I restricted-count mapping looks inverted, and the docstring and a new test were written to match — `9779a2b` — NEW

**File:** `src/lib/analysis/detect-regulation.ts:140`, docstring `:18-19`, test `src/lib/analysis/__tests__/detect-regulation.test.ts:58-61`.

```ts
-    return { regulation: "Reg G", signals };
+    return { regulation: restrictedHolders.length === 2 ? "Reg I" : "Reg G", signals };
```

with the header rewritten to `One restricted suggests Reg G, two suggest Reg I.`

Gen 9 VGC ran the other way round: **Regulation G is the two-restricted ruleset; Regulation I allows one.** Under that reading the mapping is exactly backwards, and the one *unambiguous* case is the one it gets wrong — two restricted is legal only in G, whereas one restricted is legal in both G and I, so a count-based heuristic has only one case it can be certain about and this code assigns that case to I.

**Concrete failure scenario.** A user pastes the classic Calyrex-Ice + Miraidon restricted pair. The report is tagged **Reg I** and the signal reads *"allowed in Reg G / Reg I / Reg J"*. Everything downstream that keys off the regulation tag — Explore's format filter, the format pill, legality copy — now files a Reg G team under Reg I.

What makes this a reportable finding rather than a data quibble: the commit changed behaviour, rewrote the docstring to assert the new claim, and added `expect(detectRegulation(team(["Miraidon"], ["Calyrex-Ice"]))).toBe("Reg I")` to pin it — three surfaces now agree with each other and (as far as I can establish) with nothing else. The pre-existing test one block up still asserts one restricted → `Reg G` (`:43`), so the file now encodes both halves of the inverted pair.

I cannot settle official rulings from this container, so: **verify against the official regulation text before flipping**, and if it flips, flip the docstring and both tests with it. If two-restricted really is Reg I in the season this app targets, the docstring should cite where that comes from.

`conflict_risk: false`

`TICKET: Verify the Reg G / Reg I restricted-count mapping — two restricted is currently labelled Reg I | priority: Medium | confidence: med`
Files: `src/lib/analysis/detect-regulation.ts`, `src/lib/analysis/__tests__/detect-regulation.test.ts`

---

## 6. MEDIUM — the photo importer stores the user's Gemini API key under a key that is not in the safe-storage registry — `a0b07d8` — NEW

**File:** `src/components/input/TeamPhotoImport.tsx:9`.

```ts
/** Written only when the user ticks "Remember on this device". */
const KEY_STORAGE = "vgc-gemini-key";
```

The component correctly uses `readStorage`/`writeStorage`/`removeStorage` — the half of the rule prior report §8 was about. But CLAUDE.md's registry half is not met: `safe-storage.ts` is described as holding *"every key in `STORAGE_KEYS`/`STORAGE_KEY_BUILDERS`"*, and `vgc-gemini-key` is absent (grep: zero hits for `gemini` in `safe-storage.ts`). The sibling feature in the same window got this right — `226f9b4` registered `utmAttribution` and `signUpTracked` and extended `safe-storage.test.ts` in the same commit.

**Concrete failure scenario.** The registry is what the cleanup/consent/forget-me paths enumerate. A key that is not in it is invisible to anything that iterates `STORAGE_KEYS` — so the one value in the whole app that is an actual user credential is the one value a future "clear my local data" or consent-revocation sweep will walk straight past. It is also the only key with no definition comment next to its siblings, which is how the four duplicate literals in `PasteInput.tsx` got there.

Secondary, worth a line on the same ticket: the key is stored indefinitely with no expiry, and "Forget key" is the only way out — reasonable, but the registry entry is where that note belongs. The rest of the Gemini path is carefully built (key only in `x-goog-api-key`, `redirect: "error"` so it can never follow to another host, no `value`/`name` on the input, `ph-no-capture` + `data-clarity-mask`, fixed error strings that never echo provider text, CSP `connect-src` narrowed to `generativelanguage.googleapis.com`). This is the one loose end.

`conflict_risk: true` (`src/components/input/TeamPhotoImport.tsx`'s test and `src/lib/utils/safe-storage.ts` are both in `.swarm/main-changed-files.md`)

---

## 7. MEDIUM — the team-photo validator was pinned to the M-C dex while M-D is the live format — `a0b07d8` — NEW (already fixed in tonight's tree)

**File (as shipped):** `src/lib/import/team-photo/validate.ts:2`, `:26-27`.

```ts
import { CHAMPIONS_MC_DEX } from "@/lib/data/champions-dex";
const CHAMPIONS_IDS = new Set([...CHAMPIONS_MC_DEX].map(toId));
const CHAMPIONS_SPECIES: Names = new Map([...SPECIES].filter(([id]) => CHAMPIONS_IDS.has(id)));
```

`a0b07d8` landed on 16 Dec, the same day the Reg M-D branch merged (`39f105e`), and named the M-C set. `CHAMPIONS_SPECIES` is the *preferred* name list for fuzzy matching, so the effect is bounded — an M-D-only species still matches exactly through the full `SPECIES` map, it just loses its tie-break advantage.

**Concrete failure scenario.** A photo of an M-D team shows "Tatsugiri". OCR reads it as "Tatsuguri". `match()` finds no exact hit, then calls `closest(id, CHAMPIONS_SPECIES)` — which does not contain `tatsugiri`, because it was built from the M-C dex — and falls through to `closest(id, all)` across every real species in the game, where a 1-edit tie against any other candidate makes `closest` return `null` (its tie rule). The user gets `Species "Tatsuguri" is not a name this app knows` for a Pokémon that is legal in the live format. Same for the other 26 M-D additions.

`grep` says this is already corrected in tonight's **uncommitted** working tree. Verify that change rather than re-filing; the durable fix is to take the regulation as a parameter instead of hardcoding any single reg, so the next rotation cannot reintroduce it.

`conflict_risk: true` (modified uncommitted by another agent)

---

## 8. LOW-MEDIUM — `/api/pokebin` turns every upstream redirect into "Couldn't read a team", and canonicalises a mirror host to a different host — `4aaa93e` — NEW

**File:** `src/app/api/pokebin/route.ts:35-46`; `src/lib/utils/team-links.ts:15`, `:28`.

```ts
const res = await fetch(`${link.canonicalUrl}/json`, {
  // manual: a redirect must not take the server to another host.
  redirect: "manual", …
});
if (res.status === 404) return fail("PokeBin link not found. …", 404);
if (res.status === 403 || res.status === 503) return fail(BLOCKED, 502);
if (!res.ok) return fail(UNREADABLE, 502);
```

`redirect: "manual"` is the right security posture, but no branch handles 3xx, so **any** upstream redirect lands in `!res.ok` and the user is told the paste is unreadable. The sibling `POST /api/pokepaste` in the same file tree handles 3xx explicitly (`route.ts:161-170`), so the asymmetry is within one commit.

This matters more than it would otherwise because of the host handling one file over: `POKEBIN_LINK` accepts **two** hosts (`pokebin.com` and `pokebin.malaow3.com`) and then rebuilds `canonicalUrl` as `https://pokebin.com/${id}` unconditionally. If `pokebin.com` is the alias that 301s to the `malaow3.com` origin — which is the usual reason a project's docs list both — then *every* PokeBin import returns `UNREADABLE` and the chosen canonical host is the one that can never answer.

I could not verify which host is authoritative: this container's proxy refuses `pokebin.com:443` (`connect_rejected, HTTP 403`), so this is reasoning from the code and the two-host regex, not a measurement. That is why it is LOW-MEDIUM rather than HIGH — but it is a five-minute check for anyone with network, and the fix is small either way: follow one same-host redirect explicitly (re-checking the host on the hop, as `/api/sprite` already does per prior report), or canonicalise to the host the user actually gave.

`conflict_risk: false`

---

## 9. LOW — new unit-conversion logic shipped without a test beside it — `9779a2b` — NEW

- **`src/components/report/ReportUnits.tsx:17-34`** — `useReportSpread` is the whole EV↔SP switching rule (native unit, source unit, when to convert, when to pass through, the 66/510 budget shown) and it has **no test**. `src/components/report/__tests__/` has no `ReportUnits.test.tsx`; the +20 lines in `PokemonCard.test.tsx` exercise it only through the card. The logic is pure and takes three arguments — it is a `src/lib/` function wearing a component file, which is also why CLAUDE.md's *"new logic in `src/lib/` gets a vitest test beside it"* did not catch it. I traced all six branches by hand and found no defect; the point is that nothing pins them.
- **`src/lib/analysis/stat-calculator.ts:353`** — `convertToChampionsSp` gained an `explicitSp = false` parameter and every one of the ~45 assertions in `stat-calculator.test.ts` still calls the one-argument form. The new parameter's behaviour (an explicit SP line passes through verbatim even when `isSpFormSpread` would say otherwise) is covered only indirectly, via `champions-legality.test.ts:429-434` and `detect-regulation.test.ts:48-52`. One direct assertion belongs next to the function.

Both call sites were otherwise updated consistently: all nine production callers of `convertToChampionsSp` now pass `parsed.explicitSp`, and `redact-paste.ts:52` had its `EV_LINE_RE` widened to `(?:EVs|SPs?|Stat Points)` in step with the parser — that is exactly the kind of cross-file sync that usually drifts, and it did not.

`conflict_risk: false`

---

## 10. LOW — `FormSwitch.select` lies about its argument, and the preview map mixes two keyspaces — `9667a5f` — NEW

**Files:** `src/components/report/FormPreview.tsx:7-11`, `src/components/report/PokemonCard.tsx:41`, `src/components/report/pokemon-detail/usePokemonDetailModel.ts:27-33`.

`FormSwitch.select` is typed `(species: string) => void`, and `FormSelector` duly calls `form.select("mega")` / `form.select("base")`. But for the Mega branch the model assigns `select: onToggleMega`, whose declared type in `PokemonCardProps` is `() => void` — TypeScript accepts the narrower signature, and the implementation (`previewMega(index)` in `HomePageClient.tsx:263`) ignores the argument entirely and toggles off `resolvedMegaStates` instead. It works today only because `FormSelector` guards `if (form.selected !== species)`. Remove that guard, or add a third form choice, and the control silently toggles rather than selects.

Related: `previews` stores form species names (`"Castform-Sunny"`) and the sentinels `"mega"`/`"base"` in one `Map`, so `useFormPreview` can return `selected: "mega"` for a species group and `lookupPokemon("mega")` is then expected to fail into a fallback (`usePokemonDetailModel.ts:35`). It does fail safely, but the two keyspaces should not share a map.

`conflict_risk: true` (`src/components/report/PokemonCard.tsx` not listed; `usePokemonDetailModel.ts` reached via `pokemon-detail/`)

---

## Prior findings now fixed (do not re-file)

- **14-12-26 §3 — cleanup cron and account delete orphaned public og:image blobs. FIXED.** `removeShareOgImages` was added (`src/lib/sharing/og-image.ts:87-117`) with batched concurrency, `Promise.allSettled`, and failures counted-and-logged rather than swallowed; both callers now use it (`api/cleanup/route.ts:73,99`, `api/user/delete/route.ts:151`). The docstring explains exactly why it must not throw after the DB commit — the right reasoning, written down.
- **Fork-route / team-graphic redaction drift. FIXED (VGC-358).** `team-graphic-image.tsx` now goes through the single `applyPrivateFieldRedaction(data)` entry point instead of its own `normalizePrivateFields` + `redactPasteFields` pair, and `normalizePrivateFields` fails **closed** on a malformed `privateFields` value (`redact-paste.ts:39-47`) rather than degrading to "nothing is private". 250 lines of new tests in `redact-readers.test.ts`.
- **14-12-26 §8 — unguarded `localStorage`. Substantially fixed.** `session-id.ts` and `safe-storage.ts` were both reworked in this window (+94 lines, +68 test lines). The remaining gap is the new unregistered key in §6 above, not raw access.

## Checked and clean

Recorded so the next reviewer does not redo it.

- **No `TODO`/`FIXME`/`HACK`/`XXX`/`ponytail:` introduced anywhere in `src/` across the whole window** (`git diff 4aaa93e~1..5a97c95 -- src/ | grep '^+.*\(TODO\|FIXME\|HACK\|XXX\|ponytail\)'` → empty).
- **No empty `catch {}` introduced.** Every new catch logs, returns a typed fallback, or carries a comment justifying the swallow.
- **Sprite rules honoured.** `PokemonCard`, `PokemonSlideHeader` and `SpeedTierChart` all render `PokemonSprite`; no local `<img>` fallback copy was introduced anywhere in the window. No raw Showdown URL reaches `ImageResponse` — `team-graphic-image.tsx` still goes through `resolveOgSprite`.
- **Shared API helpers used, not copied.** `/api/pokebin` and `/api/pokepaste` both use `apiGuard`; the POST path uses `readJsonBody`; the new link parsing is one shared module (`team-links.ts`) consumed by both routes and four components, and `pokepaste.ts`'s duplicated parser was deleted (-25 lines) rather than left alongside it. `fetchWithTimeout` is still a live import (used by `POST`), not a leftover.
- **`9667a5f` removed real duplication.** `PokemonCard` dropped 170 lines by adopting `usePokemonDetailModel`, retiring the old `// Mirrors PokemonCard` comment block in the hook — a genuine de-duplication, and the stale "mirrors" comment went with it.
- **Test discipline is good in this window.** `a0b07d8` shipped 551 lines of tests with 479 lines of source; `226f9b4` shipped 358 test lines for a 135-line module; `4aaa93e` added 491 test lines across three files; `31f52d4` fixed the `matchMedia` module-load throw *and* added 48 lines pinning it. `059547d` is a test-only commit tightening the photo-import feature gate.
- **`a0b07d8`'s Gemini client is carefully bounded**: key charset-checked before it can reach a header, 30 s timeout plus caller abort wired to one controller, `redirect: "error"`, `throwIfAborted()` before the request starts, base64 off the main data path, response schema-parsed twice (envelope then payload), output capped at 6 Pokémon, and every user-facing string fixed in-file so provider text can never leak. `isSupportedImage` checks magic bytes rather than `file.type`.
- **`validate.ts`'s `clampSp` terminates**: `excess > 0` implies at least one non-zero stat, and each iteration zeroes one stat or exhausts the excess; `z.number().catch(0)` keeps NaN out and `Math.min(32, …)` bounds `Infinity`.
- **`b3e438d`** is a restyle (filter chips → two selects, `overflow-x-auto` → a card). The `<option value="">Format"` / `"Rank"` entries preserve the clear-the-filter path the chips' toggle used to provide, `REGULATIONS` comes from `tags.ts` so Reg M-D is present, and `aria-label`s are on both selects. No logic defect found.
- **All 32 form-group species in `FormPreview.tsx` resolve** against `POKEMON_DATA` (checked every key); `lookupPokemon(preview.selected)` cannot return null for a group member. Note that Showdown exports Minior's core forms as `Minior-Red` etc., which match no group, so those pastes get no form selector — cosmetic.

## Not assessable in this container

- **Network**: the proxy refuses `pokebin.com`, so §8's redirect claim is reasoning, not measurement.
- **Official format data**: §1 (M-D item rotation), §3 (whether Mega Floette exists at all) and §5 (Reg G/I restricted counts) are data questions. Each needs one lookup against the official roster/rules text; none can be settled from the tree.
- **PostHog / Neon**: no credentials, no `DATABASE_URL` (per `run-meta.md`), so nothing here is sized against real event volume or a query plan.

---

## Ticket candidates

1. **Champions M-D item list retro-bans Choice Band/Specs/Assault Vest in every stored M-A–M-C report** — priority: **High**. Cite the source for `MD_ITEMS`, test it the way species are tested, and downgrade stored pre-M-D reports to a "rotated in with M-D" warning instead of a hard error. (§1)
2. **Mega Floette is advertised on a prerendered guide page while base Floette is rejected as off-roster** — priority: **High**. Resolve one way; `floette` is the only mega base missing from all four dexes. (§3)
3. **Per-card Mega choice is no longer persisted; `toggleMega` and `hasMegaOverrides` are dead** — priority: **High**. Either restore persistence or delete the dead write path and label the control a preview, as the EV/SP switch already does. (§4)
4. **Verify the Reg G / Reg I restricted-count mapping — two restricted is currently labelled Reg I** — priority: **Medium**. Docstring and a new test both encode the mapping, so all three move together. (§5)

Not filed as tickets, deliberately: §2 and §7 are being fixed in tonight's uncommitted tree — verify those changes instead. §6, §9 and §10 are small enough to fold into whichever ticket next touches those files.
