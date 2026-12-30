// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomePageServer } from "@/components/home/HomePageServer";
import { TeamPhotoImport } from "@/components/input/TeamPhotoImport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const posthogCalls = vi.hoisted(() => [] as unknown[]);
vi.mock("@/components/providers/PostHogProvider", () => {
  // Records every call to every PostHog method.
  const client = new Proxy({}, { get: (_target, method) => (...args: unknown[]) => { posthogCalls.push([String(method), ...args]); } });
  return { usePostHog: () => client };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  useUser: () => ({ isLoaded: true, isSignedIn: false, user: null }),
  useClerk: () => ({}),
  SignInButton: ({ children }: { children: React.ReactNode }) => children,
  SignUpButton: ({ children }: { children: React.ReactNode }) => children,
}));

const KEY = "AIza-test-only-key";
const STORED = "vgc-gemini-key";
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const team = {
  pokemon: [{
    species: "Incineroar", item: "Sitrus Berry", ability: "Intimidate",
    moves: ["Fake Out", "Knock Off", "Parting Shot", "Flare Blitz"], nature: "Careful", sp: null,
    confidence: { species: 1, item: 0.4, ability: 1, moves: [1, 1, 1, 1], nature: 1, sp: 0 },
  }],
};
const geminiReply = (value: unknown) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });

let container: HTMLDivElement;
let root: Root;
let canvasSize: number[];
const onImport = vi.fn();
const gemini = vi.fn<(init: RequestInit) => Promise<Response>>();
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => (url === GEMINI ? gemini(init!) : new Response("{}")));

const query = <T extends Element>(selector: string) => container.querySelector<T>(selector);
const button = (name: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === name);
const status = () => query("#team-photo-paste, details [role=status]")?.closest("details")?.querySelector("[role=status]")?.textContent;
const alertText = () => query("details [role=alert]")?.textContent;

async function open() {
  const details = query("#gemini-key, #team-photo")!.closest("details")!;
  await act(async () => {
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
  });
}
async function render() {
  await act(async () => root.render(<TeamPhotoImport onImport={onImport} />));
  await open();
}
async function saveKey({ remember = false } = {}) {
  query<HTMLInputElement>("#gemini-key")!.value = `  ${KEY} `;
  if (remember) await act(async () => query<HTMLInputElement>("#gemini-key")!.closest("form")!.querySelector<HTMLInputElement>("[type=checkbox]")!.click());
  await act(async () => button("Save key")!.click());
}
async function choosePhoto(file = new File([new Uint8Array(PNG)], "team.png", { type: "image/png" })) {
  const input = query<HTMLInputElement>("#team-photo")!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
}
/** Lets lazy chunks load and their state updates settle until `check` passes. */
const eventually = (check: () => void) => vi.waitFor(async () => {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
  check();
}, { timeout: 15_000 });

beforeEach(() => {
  localStorage.clear();
  posthogCalls.length = 0;
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 4000, height: 2000, close() {} })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage() {} } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, type) {
    canvasSize = [this.width, this.height];
    done(new Blob(["jpeg"], { type }));
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  onImport.mockReset();
  gemini.mockReset();
  fetchMock.mockClear();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("key step", () => {
  it("explains where the key goes and links to Google AI Studio", async () => {
    await render();
    expect(container.textContent).toContain("Your key and photo go straight from this browser to Google, never to our server.");
    const link = query<HTMLAnchorElement>("a")!;
    expect([link.href, link.target, link.rel]).toEqual(["https://aistudio.google.com/app/apikey", "_blank", "noopener noreferrer"]);
    expect(query("#team-photo")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("hides the key until Show key is pressed, and is masked from session recording", async () => {
    await render();
    const input = query<HTMLInputElement>("#gemini-key")!;
    expect(input.type).toBe("password");
    await act(async () => button("Show key")!.click());
    expect(input.type).toBe("text");
    await act(async () => button("Hide key")!.click());
    expect(input.type).toBe("password");
    expect(input.classList).toContain("ph-no-capture");
    expect(input.dataset.clarityMask).toBe("true");
    expect(input.autocomplete).toBe("off");
    expect(input.name).toBe("");
  });

  it("keeps the key out of storage unless Remember on this device is ticked", async () => {
    await render();
    await saveKey();
    expect(query("#team-photo")).not.toBeNull();
    expect(localStorage.length).toBe(0);
    expect(document.activeElement).toBe(query("#team-photo"));
  });

  it("remembers a ticked key for the next visit", async () => {
    await render();
    await saveKey({ remember: true });
    expect(localStorage.getItem(STORED)).toBe(KEY);

    await act(async () => root.unmount());
    root = createRoot(container);
    await render();
    expect(query("#gemini-key")).toBeNull();
    expect(query("#team-photo")).not.toBeNull();
  });

  it("Forget key clears storage and memory, and stops a read in progress", async () => {
    gemini.mockReturnValue(new Promise(() => {}));
    await render();
    await saveKey({ remember: true });
    await choosePhoto();
    await eventually(() => expect(gemini).toHaveBeenCalled());
    await act(async () => button("Forget key")!.click());
    expect(gemini.mock.calls[0][0].signal?.aborted).toBe(true);
    expect(localStorage.length).toBe(0);
    expect(query<HTMLInputElement>("#gemini-key")!.value).toBe("");
    expect(query("#team-photo")).toBeNull();
    expect(document.activeElement).toBe(query("#gemini-key"));
  });

  it("Forget key unticks Remember, so the next key is not saved unless ticked again", async () => {
    await render();
    await saveKey({ remember: true });
    await act(async () => button("Forget key")!.click());
    expect(query<HTMLInputElement>("[type=checkbox]")!.checked).toBe(false);
    await saveKey();
    expect(query("#team-photo")).not.toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("never puts the key in the page's HTML, typed, shown or saved", async () => {
    await render();
    query<HTMLInputElement>("#gemini-key")!.value = KEY;
    await act(async () => button("Show key")!.click());
    expect(container.innerHTML).not.toContain(KEY);
    await saveKey({ remember: true });
    expect(container.innerHTML).not.toContain(KEY);
  });
});

describe("reading a photo", () => {
  it("sends a 1600 px JPEG, shows the paste and what to check, and imports the edited text", async () => {
    gemini.mockResolvedValue(geminiReply(team));
    await render();
    await saveKey();
    await choosePhoto();
    await eventually(() => expect(query("textarea")).not.toBeNull());

    expect(canvasSize).toEqual([1600, 800]);
    const sent = JSON.parse(gemini.mock.calls[0][0].body as string).contents[0].parts[0].inline_data;
    expect(sent).toEqual({ mime_type: "image/jpeg", data: btoa("jpeg") });
    expect(status()).toContain("Found 1 Pokémon");
    expect([...container.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      'Hard to read · Incineroar: Item "Sitrus Berry" was hard to read. Check it.',
      "Missing · Whole team: The photo does not show Stat Points. Without them, the report uses 0 in every stat.",
    ]);

    const textarea = query<HTMLTextAreaElement>("textarea")!;
    expect(textarea.value).toContain("Incineroar @ Sitrus Berry");
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    await act(async () => {
      setValue.call(textarea, "Incineroar @ Safety Goggles");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onImport).not.toHaveBeenCalled();
    await act(async () => button("Use this team")!.click());
    expect(onImport).toHaveBeenCalledExactlyOnceWith("Incineroar @ Safety Goggles");
  });

  it.each([
    ["a GIF named as a PNG", new File(["GIF89a"], "a.png", { type: "image/png" }), "Use a JPEG, PNG or WebP image."],
    ["a file over 10 MB", new File([new Uint8Array(PNG), new Uint8Array(10 * 1024 * 1024)], "a.png"), "That image is too large. The limit is 10 MB."],
  ])("refuses %s without sending it", async (_name, file, message) => {
    await render();
    await saveKey();
    await choosePhoto(file);
    await eventually(() => expect(alertText()).toBe(message));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["JPEG", [0xff, 0xd8, 0xff, 0xe0]],
    ["WebP", [...new TextEncoder().encode("RIFF\n\n\n\nWEBP")]],
  ])("accepts a %s", async (_name, bytes) => {
    gemini.mockResolvedValue(geminiReply(team));
    await render();
    await saveKey();
    await choosePhoto(new File([new Uint8Array(bytes)], "team"));
    await eventually(() => expect(query("textarea")).not.toBeNull());
  });

  it("says so when the browser cannot open the image", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => { throw new Error("decode"); }));
    await render();
    await saveKey();
    await choosePhoto();
    await eventually(() => expect(alertText()).toBe("Could not open that image. Try a screenshot."));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("frees the decoded image when encoding fails", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 4000, height: 2000, close })));
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(() => { throw new Error("encode"); });
    await render();
    await saveKey();
    await choosePhoto();
    await eventually(() => expect(alertText()).toBe("Could not open that image. Try a screenshot."));
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({ drawImage() { throw new Error("draw"); } } as never);
    await choosePhoto();
    await eventually(() => expect(close).toHaveBeenCalledTimes(2));
  });

  it("shows a rejected key and keeps Forget key available", async () => {
    gemini.mockResolvedValue(new Response(`API key not valid: ${KEY}`, { status: 400 }));
    await render();
    await saveKey();
    await choosePhoto();
    await eventually(() => expect(alertText()).toBe("Google rejected this API key. Check it in Google AI Studio."));
    expect(container.innerHTML).not.toContain(KEY);
    expect(button("Forget key")).toBeDefined();
  });

  it("says when the photo has no team", async () => {
    gemini.mockResolvedValue(geminiReply({ pokemon: [] }));
    await render();
    await saveKey();
    await choosePhoto();
    await eventually(() => expect(alertText()).toContain("No Pokémon team was found"));
  });

  it("Cancel stops the read and ignores a late reply", async () => {
    let answer!: (response: Response) => void;
    gemini.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await render();
    await saveKey();
    await choosePhoto();
    await eventually(() => expect(gemini).toHaveBeenCalled());
    expect(status()).toContain("Reading your photo");
    await act(async () => button("Cancel")!.click());
    expect(gemini.mock.calls[0][0].signal?.aborted).toBe(true);
    await act(async () => { answer(geminiReply(team)); await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(query("textarea")).toBeNull();
    expect(status()).toBe("");
  });
});

it("home page has no photo import when the flag is unset", async () => {
  vi.stubEnv("NEXT_PUBLIC_FEATURE_PHOTO_IMPORT", undefined);
  await act(async () => root.render(<HomePageServer />));
  // Give a lazy chunk time to appear, so absence means "not rendered", not "not loaded yet".
  await act(async () => { await import("@/components/input/TeamPhotoImport"); await new Promise((resolve) => setTimeout(resolve, 200)); });
  expect(query("textarea")).not.toBeNull();
  expect(container.textContent).not.toContain("Import from a photo");
  expect(query("#gemini-key")).toBeNull();
}, 30_000);

it("home page, key to report: the key only leaves in the x-goog-api-key header to Google", async () => {
  const consoleSpies = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level));
  gemini.mockResolvedValue(geminiReply(team));
  vi.stubEnv("NEXT_PUBLIC_FEATURE_PHOTO_IMPORT", "1");
  await act(async () => root.render(<HomePageServer />));
  await eventually(() => expect(query("#gemini-key")).not.toBeNull());
  await open();
  await saveKey({ remember: true });
  await choosePhoto();
  await eventually(() => expect(query("#team-photo-paste")).not.toBeNull());
  await act(async () => button("Use this team")!.click());
  // The import screen goes away only once the team has been analyzed.
  await eventually(() => {
    expect(query("#team-photo-paste")).toBeNull();
    expect(container.textContent).toContain("Incineroar");
  });

  const carrying = fetchMock.mock.calls.filter(([url, init]) =>
    JSON.stringify([String(url), [...new Headers(init?.headers)], String(init?.body)]).includes(KEY));
  expect(carrying).toHaveLength(1);
  const [url, init] = carrying[0];
  expect(url).toBe(GEMINI);
  expect([...new Headers(init!.headers)].filter(([, value]) => value.includes(KEY))).toEqual([["x-goog-api-key", KEY]]);
  expect(init!.body).not.toContain(KEY);

  // The PostHog recorder is live: importing a team captures an event.
  expect(JSON.stringify(posthogCalls)).toContain("team_created");
  expect(JSON.stringify(posthogCalls)).not.toContain(KEY);
  expect(JSON.stringify(consoleSpies.flatMap((spy) => spy.mock.calls.map((call) => call.map(String))))).not.toContain(KEY);
  expect(document.documentElement.outerHTML).not.toContain(KEY);
  expect(location.href).not.toContain(KEY);
  expect(Object.entries({ ...localStorage, ...sessionStorage }).filter(([, value]) => value.includes(KEY))).toEqual([[STORED, KEY]]);
}, 30_000);

describe("photo import client-side gate (HomePageClient rendered directly)", () => {
  async function renderClient() {
    const { I18nProvider } = await import("@/lib/i18n");
    const HomePageClient = (await import("@/components/home/HomePageClient")).default;
    await act(async () => root.render(<I18nProvider><HomePageClient preview={null} tournamentTeams={null} steps={null} about={null} /></I18nProvider>));
  }

  it("hides 'Import from a photo' when the flag is unset", async () => {
    vi.stubEnv("NEXT_PUBLIC_FEATURE_PHOTO_IMPORT", undefined);
    await renderClient();
    await act(async () => { await import("@/components/input/TeamPhotoImport"); await new Promise((resolve) => setTimeout(resolve, 200)); });
    expect(query("textarea")).not.toBeNull();
    expect(container.textContent).not.toContain("Import from a photo");
    expect(query("#gemini-key")).toBeNull();
  }, 30_000);

  it("shows 'Import from a photo' when the flag is 1", async () => {
    vi.stubEnv("NEXT_PUBLIC_FEATURE_PHOTO_IMPORT", "1");
    await renderClient();
    await eventually(() => expect(container.textContent).toContain("Import from a photo"));
  }, 30_000);
});
