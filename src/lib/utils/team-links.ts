export interface TeamLink {
  kind: "pokepaste" | "pokebin";
  id: string;
  /** Rebuilt from the id on a fixed host; never a piece of the user's input. */
  canonicalUrl: string;
}

export interface TeamLinkResult {
  paste: string;
  title: string | null;
}

// Scheme optional, host case-insensitive, any ?query or #fragment ignored.
const POKEPASTE_LINK = /^(?:https?:\/\/)?(?:www\.)?pokepast\.es\/([a-z0-9]+)(?:\/raw)?\/?(?:[?#].*)?$/i;
const POKEBIN_LINK = /^(?:https?:\/\/)?(?:pokebin\.com|pokebin\.malaow3\.com)\/([0-9a-f]{16})\/?(?:[?#].*)?$/i;

/** Recognise a PokePaste or PokeBin team link; null for anything else. */
export function parseTeamLink(input: string): TeamLink | null {
  const trimmed = input.trim();

  const pokepasteId = POKEPASTE_LINK.exec(trimmed)?.[1];
  if (pokepasteId) {
    return { kind: "pokepaste", id: pokepasteId, canonicalUrl: `https://pokepast.es/${pokepasteId}` };
  }

  const pokebinId = POKEBIN_LINK.exec(trimmed)?.[1].toLowerCase();
  if (pokebinId) {
    return { kind: "pokebin", id: pokebinId, canonicalUrl: `https://pokebin.com/${pokebinId}` };
  }

  return null;
}

/** Fetch the team behind a link through our API proxy. Throws with a message fit to show the user. */
export async function fetchTeamLink(url: string): Promise<TeamLinkResult> {
  const link = parseTeamLink(url);
  if (!link) throw new Error("Paste a PokePaste or PokeBin link.");

  const res = await fetch(`/api/${link.kind}?url=${encodeURIComponent(link.canonicalUrl)}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Failed to fetch (${res.status})`);
  }
  const data = await res.json();
  // VGC-410: res.json() is `any` — an upstream error payload or schema change can
  // carry a missing/non-string `paste`, which would reach parseShowdownTeam and
  // throw "Cannot read properties of undefined (reading 'split')".
  if (typeof data?.paste !== "string") {
    throw new Error("That link returned no team data.");
  }
  return { paste: data.paste, title: typeof data.title === "string" ? data.title : null };
}

/** Largest upstream response the link proxies will read. */
export const MAX_TEAM_LINK_BYTES = 100 * 1024;

/** Read a response as text, or null once it passes `max` bytes. Content-Length may be absent or wrong. */
export async function readTextCapped(res: Response, max = MAX_TEAM_LINK_BYTES): Promise<string | null> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}
