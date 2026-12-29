import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useRouter: () => ({ replace: () => {} }) }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(async () => ({ userId: null })) }));
vi.mock("@/lib/cache", async (orig) => ({
  ...(await orig<typeof import("@/lib/cache")>()),
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => undefined),
}));

import { getDb } from "@/lib/db";
import { GET as creator } from "@/app/api/creator/[name]/route";
import { GET as explore } from "@/app/api/explore/route";
import { GET as spotlight } from "@/app/api/spotlight/route";
import EmbedPage from "@/app/embed/[id]/page";
import SharePage, { generateMetadata } from "@/app/s/[id]/page";

const TEAM = "Pikachu @ Light Ball\n- Protect\n\nRaichu\n- Fake Out";
const LONG = `${TEAM}\n\nPichu\n${"- Protect\n".repeat(50_000)}\nGarchomp`;

/** One stored public report. Other tables are empty. */
function store(paste: string, extra: Record<string, unknown> = {}) {
  const row = { id: "abcd1234", is_public: true, is_unlisted: false, version: 1, data: { paste, creatorName: "Ash", tournamentName: "Worlds", ...extra }, created_at: new Date(), updated_at: new Date(), view_count: 1 };
  vi.mocked(getDb).mockReturnValue((async (strings: TemplateStringsArray) =>
    /^\s*SELECT (s\.)?(id, (s\.)?)?data\b/.test(strings.join("?")) ? [row] : []) as never);
}

/** The HTML of a server component, without a DOM. */
const html = async (page: Promise<unknown>) => renderToStaticMarkup((await page) as never);
const params = { params: Promise.resolve({ id: "abcd1234" }) };
const species = (names: string[], text: string) => names.filter((name) => text.includes(name));

/** Regression (critic pass 4, review 1): pages that show the species of a stored report. */
it.each([
  ["/embed/[id]", () => html(EmbedPage(params))],
  ["/s/[id]", async () => (await html(SharePage(params))) + JSON.stringify(await generateMetadata({ ...params, searchParams: Promise.resolve({}) }))],
])("%s shows no hidden item of a longer report", async (_name, read) => {
  store("Pikachu\n- Protect\n\nLight Ball\u2028".padStart(16_000, "\n") + "(Raichu) @ Light Ball\n- Fake Out", { privateFields: ["item"] });
  expect(species(["Light Ball"], await read())).toEqual([]);
  store("Pikachu\n- Protect\n\nLight Ball\u2028(Raichu) @ Light Ball\n- Fake Out", { privateFields: ["item"] });
  expect(species(["Pikachu", "Raichu", "Light Ball"], await read())).toEqual(["Pikachu", "Raichu"]);
});

const routes: [string, () => Promise<Record<string, unknown>>][] = [
  ["/api/explore", async () => (await (await explore(new Request("https://x.test/api/explore") as never)).json()).reports[0]],
  ["/api/creator/[name]", async () => (await (await creator(new Request("https://x.test/api/creator/Ash"), { params: Promise.resolve({ name: "Ash" }) })).json()).reports[0]],
  ["/api/spotlight", async () => (await (await spotlight(new Request("https://x.test/api/spotlight"))).json()).spotlight],
];

beforeEach(() => vi.clearAllMocks());

/** Regression (critic pass 4): a report saved before the 16,000 character limit was parsed in full on every list. */
describe.each(routes)("%s", (_name, read) => {
  it("still lists a longer report, by the Pokemon that end within the limit", async () => {
    store(LONG);
    expect(await read()).toMatchObject({ id: "abcd1234", tournamentName: "Worlds", species: ["Pikachu", "Raichu"] });
  });

  it("lists every Pokemon of a report within the limit", async () => {
    store(`${TEAM}\n\nGarchomp`);
    expect(await read()).toMatchObject({ species: ["Pikachu", "Raichu", "Garchomp"] });
  });

  // Regression (critic pass 4, review 2): the cut made a Pokemon of half a nickname.
  it("shows no Pokemon that is not in a longer report", async () => {
    store("Pikachu\n- Protect\n\nLight Ball\u2028".padStart(16_000, "\n") + "(Raichu) @ Light Ball\n- Fake Out");
    expect(await read()).toMatchObject({ id: "abcd1234", species: ["Pikachu"] });
  });

  // Regression (critic pass 4, review 1): the cut made a Pokemon of the hidden item in a nickname.
  it("shows no hidden item of a longer report", async () => {
    store("Pikachu\n- Protect\n\nLight Ball\u2028".padStart(16_000, "\n") + "(Raichu) @ Light Ball\n- Fake Out", { privateFields: ["item"] });
    expect(await read()).toMatchObject({ id: "abcd1234", species: [] });
  });

  it("shows no hidden item of a report within the limit", async () => {
    store("Pikachu\n- Protect\n\nLight Ball\u2028(Raichu) @ Light Ball\n- Fake Out", { privateFields: ["item"] });
    expect(await read()).toMatchObject({ species: ["Pikachu", "Raichu"] });
  });
});
