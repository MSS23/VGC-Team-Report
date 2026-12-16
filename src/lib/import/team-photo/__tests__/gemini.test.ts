// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readTeamPhoto } from "../gemini";

const KEY = "AIza-test-only-key";
const mon = {
  species: "Incineroar", item: "Sitrus Berry", ability: "Intimidate", moves: ["Fake Out"], nature: null, sp: null,
  confidence: { species: 0.9, item: 0.9, ability: 0.9, moves: [0.9], nature: 0, sp: 0 },
};
const reply = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
const image = new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" });
const fetchMock = vi.fn<typeof fetch>();
const read = (timeoutMs?: number, key = KEY) => readTeamPhoto(image, key, new AbortController().signal, timeoutMs);
/** Never answers, but stops when aborted, as fetch does. */
const hang: typeof fetch = (_url, init) => new Promise((_resolve, reject) => {
  const abort = () => reject(new DOMException("aborted", "AbortError"));
  if (init!.signal!.aborted) abort();
  init!.signal!.addEventListener("abort", abort);
});

beforeEach(() => { vi.stubGlobal("fetch", fetchMock); });
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("readTeamPhoto", () => {
  it("sends the image to Google with the key in the header only, and returns the team", async () => {
    fetchMock.mockResolvedValue(reply(JSON.stringify({ pokemon: [mon] })));
    expect(await read()).toEqual([mon]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe(KEY);
    expect(init?.body).not.toContain(KEY);
    expect(init?.redirect).toBe("error");
    const body = JSON.parse(init?.body as string);
    expect(body.contents[0].parts[0]).toEqual({ inline_data: { mime_type: "image/jpeg", data: "AQID" } });
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", responseSchema: { type: "OBJECT" } });
  });

  it("treats missing confidence as not sure", async () => {
    fetchMock.mockResolvedValue(reply(JSON.stringify({ pokemon: [{ ...mon, confidence: undefined }] })));
    expect((await read())[0].confidence.species).toBe(0);
  });

  // Every provider body and network error here quotes the key, so a leak would show.
  const status = (code: number) => async () => new Response(`bad key ${KEY}`, { status: code });
  const REJECTED = "Google rejected this API key. Check it in Google AI Studio.";
  const UNREADABLE = "Gemini could not read that photo. Try a clearer photo or a screenshot.";
  const errorPaths: [string, typeof fetch, string, number?][] = [
    ["HTTP 400", status(400), REJECTED],
    ["HTTP 401", status(401), REJECTED],
    ["HTTP 403", status(403), REJECTED],
    ["HTTP 429", status(429), "Your Gemini key hit its rate limit or quota. Try again later."],
    ["HTTP 500", status(500), "Gemini is not available right now. Try again later."],
    ["a network failure", async () => { throw new TypeError(`fetch failed ${KEY}`); }, "Could not reach Google Gemini. Check your connection and try again."],
    ["a timeout", hang, "Reading the photo took too long. Try again.", 10],
    ["a body that is not JSON", async () => new Response(`<html>${KEY}`), UNREADABLE],
    ["model text that is not JSON", async () => reply(`Sure! ${KEY}`), UNREADABLE],
    ["JSON of the wrong shape", async () => reply(`{"team":"${KEY}"}`), UNREADABLE],
    ["a blocked reply", async () => Response.json({ promptFeedback: { blockReason: "SAFETY" } }), UNREADABLE],
  ];
  it.each(errorPaths)("%s: shows a fixed message, and the key is nowhere in the error or the console", async (_name, response, message, timeoutMs) => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level));
    fetchMock.mockImplementation(response);
    const error = await read(timeoutMs).catch((e) => e);
    expect(error.message).toBe(message);
    expect(error.cause).toBeUndefined();
    expect(`${error} ${error.stack} ${JSON.stringify(error)}`).not.toContain(KEY);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it("rejects text that cannot be a key before sending anything", async () => {
    const error = await read(undefined, "AIza ключ").catch((e) => e);
    expect(error.message).toBe(REJECTED);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends nothing when the user cancels while the image is being encoded", async () => {
    const cancel = new AbortController();
    const result = readTeamPhoto(image, KEY, cancel.signal).catch((e) => e);
    cancel.abort();
    expect(await result).toBeInstanceOf(Error);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops the request when the user cancels", async () => {
    fetchMock.mockImplementation(hang);
    const cancel = new AbortController();
    const result = readTeamPhoto(image, KEY, cancel.signal).catch((e) => e);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    cancel.abort();
    expect(await result).toBeInstanceOf(Error);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
