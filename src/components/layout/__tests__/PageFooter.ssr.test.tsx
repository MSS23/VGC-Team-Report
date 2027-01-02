import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/champions" }));

import { PageFooter } from "../PageFooter";

const PAGES = ["/", "/explore", "/champions", "/compare", "/explore/spreads", "/tools/ev-to-sp", "/blog", "/changelog", "/faq", "/support", "/feedback", "/privacy", "/terms", "/tournaments"];
const hrefs = (html: string) => [...html.matchAll(/href="(\/[^"]*)"/g)].map((match) => match[1]);

it("links every page in the prerendered HTML, with the credit, disclaimer and cookie settings", () => {
  const html = renderToStaticMarkup(<PageFooter />);
  expect(hrefs(html).sort()).toEqual([...PAGES].sort());
  expect(html).toMatch(/aria-current="page"[^>]*href="\/champions"|href="\/champions"[^>]*aria-current="page"/);
  for (const text of ["Manraj Sidhu", "Not affiliated with Nintendo or The Pokémon Company", "Cookie Settings"]) expect(html).toContain(text);
});

it("drops only the feedback link on the feedback page", () => {
  expect(hrefs(renderToStaticMarkup(<PageFooter hideFeedback />)).sort()).toEqual(PAGES.filter((page) => page !== "/feedback").sort());
});
