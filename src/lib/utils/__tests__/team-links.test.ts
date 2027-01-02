import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTeamLink, parseTeamLink, readTextCapped } from "../team-links";
import { detectImportSource } from "../multi-import";

const BIN = "0123456789abcdef";
const PASTE = { kind: "pokepaste", id: "abc123", canonicalUrl: "https://pokepast.es/abc123" };
const POKEBIN = { kind: "pokebin", id: BIN, canonicalUrl: `https://pokebin.com/${BIN}` };

afterEach(() => vi.unstubAllGlobals());

describe("parseTeamLink", () => {
  it.each([
    "https://pokepast.es/abc123",
    "http://pokepast.es/abc123",
    "https://www.pokepast.es/abc123",
    "pokepast.es/abc123",
    "https://pokepast.es/abc123/",
    "https://pokepast.es/abc123/raw",
    "https://pokepast.es/abc123/raw/",
    "  https://pokepast.es/abc123\n",
    "https://pokepast.es/abc123?utm_source=x",
    "https://pokepast.es/abc123/raw?a=1#top",
    "https://pokepast.es/abc123#top",
    "https://pokepast.es/abc123?title=my team#top cut",
    "HTTPS://WWW.POKEPAST.ES/abc123",
  ])("reads the PokePaste link %j", (input) => {
    expect(parseTeamLink(input)).toEqual(PASTE);
    expect(detectImportSource(input)).toBe("pokepaste");
  });

  it("keeps the case of a PokePaste id", () => {
    expect(parseTeamLink("https://pokepast.es/AbC123")?.id).toBe("AbC123");
  });

  it.each([
    `https://pokebin.com/${BIN}`,
    `http://pokebin.com/${BIN}/`,
    `pokebin.com/${BIN}`,
    `https://pokebin.malaow3.com/${BIN}`,
    `  https://POKEBIN.com/${BIN}?x=1#y `,
    `https://pokebin.com/${BIN.toUpperCase()}`,
    `https://pokebin.com/${BIN}?title=my%20team and more`,
  ])("reads the PokeBin link %j", (input) => {
    expect(parseTeamLink(input)).toEqual(POKEBIN);
    expect(detectImportSource(input)).toBe("pokebin");
  });

  it.each([
    "",
    "https://pokepast.es",
    "https://pokepast.es/",
    "https://pokepast.es/abc123/edit",
    "https://pokepast.es/abc-123",
    "https://pokepast.es.evil.example/abc123",
    "https://evilpokepast.es/abc123",
    "https://pokepast.es@evil.example/abc123",
    "https://pokepast.es:8443/abc123",
    "https://evil.example/?u=https://pokepast.es/abc123",
    "ftp://pokepast.es/abc123",
    "https://pokepast.es/abc123\nhttps://pokepast.es/def456",
    "https://pokebin.com/about",
    `https://pokebin.com/${BIN}0`,
    `https://pokebin.com/${BIN.slice(1)}`,
    "https://pokebin.com/0123456789abcdeg",
    `https://pokebin.com/${BIN}/../admin`,
    `https://api.pokebin.com/${BIN}`,
    `https://pokebin.com.evil.example/${BIN}`,
    `https://evil.example/${BIN}`,
  ])("rejects %j", (input) => {
    expect(parseTeamLink(input)).toBeNull();
  });
});

describe("fetchTeamLink", () => {
  it("asks the matching route for the cleaned-up link", async () => {
    const fetchMock = vi.fn(async () => Response.json({ paste: "team", title: "Rain" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchTeamLink(`https://pokebin.malaow3.com/${BIN}?x=1`)).resolves.toEqual({ paste: "team", title: "Rain" });
    expect(fetchMock).toHaveBeenLastCalledWith(`/api/pokebin?url=${encodeURIComponent(POKEBIN.canonicalUrl)}`);
    await fetchTeamLink("http://pokepast.es/abc123/raw/");
    expect(fetchMock).toHaveBeenLastCalledWith(`/api/pokepaste?url=${encodeURIComponent(PASTE.canonicalUrl)}`);
  });

  it("throws the server's message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "PokeBin link not found." }, { status: 404 })));
    await expect(fetchTeamLink(POKEBIN.canonicalUrl)).rejects.toThrow("PokeBin link not found.");
  });

  // VGC-410: a 200 body whose `paste` is missing or not a string used to be returned
  // as a declared `paste: string`, so the import flow died in parseShowdownTeam with
  // "Cannot read properties of undefined (reading 'split')" instead of a useful message.
  it.each([
    ["no paste key", { title: "Rain" }],
    ["a null paste", { paste: null }],
    ["a non-string paste", { paste: { text: "team" } }],
    ["an error payload", { error: "upstream exploded" }],
    ["an empty body", {}],
    ["a null body", null],
  ])("VGC-410: rejects a malformed upstream body with %s", async (_label, body) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body)));
    await expect(fetchTeamLink(PASTE.canonicalUrl)).rejects.toThrow("That link returned no team data.");
  });

  it("VGC-410: drops a non-string title instead of passing it off as a string", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ paste: "team", title: { name: "Rain" } })));
    await expect(fetchTeamLink(PASTE.canonicalUrl)).resolves.toEqual({ paste: "team", title: null });
  });
});

describe("readTextCapped", () => {
  it("allows exactly the cap and refuses one byte more", async () => {
    await expect(readTextCapped(new Response("abcd"), 4)).resolves.toBe("abcd");
    await expect(readTextCapped(new Response("abcde"), 4)).resolves.toBeNull();
  });
});
