import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Session recordings showed the rental code in the Share dialog: a portal is outside the masked report.
// Both tools need their own mark: `ph-mask` for PostHog, `data-clarity-mask` for Clarity.
it.each([
  ["src/components/home/HomePageClient.tsx", 2], // the report and its print copy
  ["src/components/home/GuestShareDialog.tsx", 1],
  ["src/components/ui/ShareModal.tsx", 1],
  ["src/components/ui/OTSSheetModal.tsx", 1],
  ["src/components/report/InlinePokemonEditor.tsx", 1],
  ["src/components/social/VersionHistoryPanel.tsx", 1],
  ["src/app/s/[id]/hero.tsx", 2],
])("%s masks its text in session recordings", (file, count) => {
  const source = readFileSync(file, "utf8");
  expect(source.match(/className=(?:"|\{cn\(\s*")ph-mask /g)).toHaveLength(count);
  expect(source.match(/data-clarity-mask="true"/g)).toHaveLength(count);
});

// A recorder keeps the `src` and `alt` of a masked image, and a QR code can be read from its `src`.
it.each(["src/components/report/TeamOverview.tsx", "src/components/ui/OTSSheetModal.tsx"])("%s keeps its QR code out of recordings", (file) => {
  const image = readFileSync(file, "utf8").match(/<img[^>]*src=\{qrDataUrl\}[^>]*>/)?.[0];
  expect(image).toContain('className="ph-no-capture ');
  expect(image).toContain('alt="QR code for ');
});
