# Research synthesis — run 07-12-26

## 0. The finding that dominates this run

**Draft PR #99 (`swarm-nightly-2026-11-30` → `main`) has 17 unmerged commits covering 12 In
Review tickets, and has been open 7 days.** It touches **56 source files**. Nothing in it is
on `main`.

Consequences, all of which shaped tonight's plan:
- It is the real blocker on the board, not a shortage of swarm throughput.
- Six tickets that were otherwise tonight's best candidates (VGC-363, VGC-364, VGC-365 part 1,
  VGC-378, VGC-379, and the VGC-385–389 rage-click dedupe root cause) target files PR #99
  already edits. Implementing them tonight would have manufactured merge conflicts in exactly
  those files. They were deliberately NOT implemented. See `.swarm/board-reconciliation-07-12-26.md`.
- VGC-363 is the clearest case: it was *already* deferred once by the 30-11 run because
  `MegaLandingContent.tsx` was owned by that run's VGC-344 agent — and VGC-344's work is
  sitting in PR #99. Deferred twice now by the same unmerged branch.
- `src/app/changelog/data.ts` is in PR #99, and both branches add a top entry claiming
  **version 5.34**. A conflict there is unavoidable; tonight's entry is numbered **5.35** to
  make the resolution mechanical.

**Recommended merge order: PR #99 first, then tonight's PR.**

## 1. Tickets verified ALREADY DONE or INVALID — close these, do not implement

| Ticket | Verdict | Evidence |
|---|---|---|
| VGC-226 (P2, rental-code field) | **Already shipped — close** | `src/components/ui/ShareModal.tsx:30-34,286-296,443` has the full rental-code copy-to-clipboard block; `src/app/api/share/route.ts:74` accepts `rentalCode`; `PdfExport.tsx` threads it. Orchestrator verified by grep, independently of the agent that reported it. |
| VGC-226 spec defect | Spec is wrong | The ticket specifies "6 chars alphanumeric". Champions replica/rental codes are **10** characters (e.g. `QGYAG5WE3C`). A 6-char validator would reject every valid code. Sources are content farms — confirm against a first-party Play! Pokémon source before anyone writes a validator. |
| VGC-153 (P2, tiered publishing) | **No demand evidence — do not build** | Targeted search found nothing. Counter-evidence: coaching listings advertise spread review (so coaches want spreads *visible*), and the axis players actually care about is **time** (embargo until after an event), not which fields are public. A cheap unlisted/embargo mode fits the evidence; tiered field-level publishing does not. |
| VGC-362 (P3, shares.species missing) | Premise contradicted by VGC-371 | VGC-371 states the column was dropped deliberately (`drop-species-column.sql`, VGC-218) and that VGC-362 should be closed. Adjudicated by the W-A agent tonight — see its verdict in the PR body. Adding the column back would have been a real regression. |

That is four tickets removed from the board by *not* writing code. Worth more than four more
research tickets.

## 2. Instrument failures this run (affects how much to trust §3)

- **No PostHog credentials** in the container → zero PostHog-driven prioritisation, zero
  `[PostHog]` tickets filed. See `.swarm/posthog-insights.md`. (Tracked: VGC-220.)
- **Egress is 403 at the proxy for all direct HTTP.** `WebFetch` and `curl` failed for every
  host including a control domain; only `WebSearch` worked. So every competitor and community
  claim below is a search-result summary, not a read of a primary source, and is tagged as
  such in the underlying reports. **This confirms VGC-255 (P1) is still live and unfixed.**
- **Linear MCP is connected to the wrong workspace** (Atlaria, not VGC). All Linear I/O
  tonight went through `LINEAR_API_KEY` + GraphQL instead.

## 3. Opportunities worth filing (GOAL B)

Deliberately short. The backlog is 87 deep with 77 In Review; adding volume here is the
documented failure mode (VGC-265, VGE-342). Only findings that are both new and concrete:

1. **Outcome-attached reports.** Nothing in the market ties a team to its result in an
   artifact the builder owns. `match_logs` already stores win/loss and tournament name behind
   auth and shows it to nobody. An opt-in "7-2 at <event>" badge on public reports and their
   OG card is small, and is the one thing a competitor cannot copy by adding an export button.
2. **Open Team Sheet readability.** Three independently maintained browser extensions exist
   solely to make Showdown's Open Team Sheet readable — forks plus cross-browser ports is the
   strongest demand signal found all night. The repo already has `OTSSheetModal.tsx`; worth
   checking how close it is to what those extensions do.
3. **Champions SP confusion is an SEO/AEO opening.** Published guides contradict each other
   and at least one states there is no per-stat cap, which is wrong. Our implementation
   (4-then-8 ladder, 32 cap) matches outside consensus. `/tools/ev-to-sp` already targets this.
4. **Reg M-D went live 2 Dec 2026.** CLAUDE.md still describes M-C as current (Sep 9 – Dec 2
   2026) and competitors have already moved. NOT acted on tonight: CLAUDE.md carries a standing
   instruction that "Reg M-D format work is held until he says ship." Filed so the doc drift is
   at least visible.

## 4. Blocked by PR #99 — ready to go the moment it merges

- C1's single safe deletion: `exportAsPdf` + its `getJsPDF` cascade,
  `src/lib/utils/export-report.ts:96-119` and `:3-7`, ~28 LOC. `rg -w exportAsPdf` returns only
  its own declaration. Keep `jspdf` itself — live via `OTSSheetModal.tsx:29`. **That file is in
  PR #99**, hence ticket-only tonight.
- `STORAGE_KEYS` inversion: 10 registry entries read as unreferenced because 10 call sites
  hardcode the same string literals, and `PasteInput.tsx` uses bare `localStorage`. This is a
  CLAUDE.md convention violation, not dead code — fix the call sites, keep the registry.
  `safe-storage.ts` is in PR #99.
