import { describe, expect, it } from "vitest";
import { isBlockedBot } from "../bot-detection";

describe("isBlockedBot", () => {
  // Discord reads the page as Discordbot, and can fetch the picture as an old Firefox.
  it.each([
    "Twitterbot/1.0",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 11.6; rv:92.0) Gecko/20100101 Firefox/92.0",
  ])("lets the link preview fetcher %s through", (userAgent) => {
    expect(isBlockedBot(userAgent)).toBe(false);
  });

  it("still blocks a scraper and an empty user agent", () => {
    expect(isBlockedBot("sqlmap/1.7")).toBe(true);
    expect(isBlockedBot("")).toBe(true);
  });
});
