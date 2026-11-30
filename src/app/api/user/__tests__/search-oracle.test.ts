import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));

import { auth, clerkClient } from "@clerk/nextjs/server";
import { GET } from "@/app/api/user/search/route";

// Clerk's `getUserList({ query })` matches email addresses, phone numbers and
// user ids as well as names, so the stub returns its hits regardless of the
// query — exactly as the real API would for an email probe.
const BY_USERNAME = { id: "u_ash", username: "ashketchum", firstName: null, lastName: null, imageUrl: "a.png" };
const BY_EMAIL = { id: "u_red", username: "pikafan", firstName: "Red", lastName: "Oak", imageUrl: "r.png" };
const SELF = { id: "u_self", username: "me", firstName: null, lastName: null, imageUrl: "s.png" };

const getUserList = vi.fn(async () => ({ data: [BY_USERNAME, BY_EMAIL, SELF] }));

function search(q: string) {
  return GET(new Request(`https://x.test/api/user/search?q=${encodeURIComponent(q)}`));
}
const ids = async (res: Response) => ((await res.json()).users as Array<{ id: string }>).map((u) => u.id);

beforeEach(() => {
  vi.mocked(auth).mockResolvedValue({ userId: "u_self" } as never);
  getUserList.mockClear();
  vi.mocked(clerkClient).mockResolvedValue({ users: { getUserList } } as never);
});

describe("GET /api/user/search — no account-existence oracle", () => {
  it("regression: an email address must never confirm that an account exists, even though Clerk matched on it", async () => {
    const res = await search("victim@example.com");
    expect(res.status).toBe(200);
    await expect(ids(res)).resolves.toEqual([]);
  });

  it("a partial email cannot defeat the filter either", async () => {
    for (const probe of ["victim@exa", "victim@", "@example.com", "+15551234567"]) {
      await expect(ids(await search(probe))).resolves.toEqual([]);
    }
  });

  it("a user id probe returns nothing", async () => {
    await expect(ids(await search("u_red"))).resolves.toEqual([]);
  });

  it("still finds people by username", async () => {
    await expect(ids(await search("ashket"))).resolves.toEqual(["u_ash"]);
  });

  it("still finds people by first, last and full display name", async () => {
    await expect(ids(await search("red"))).resolves.toEqual(["u_red"]);
    await expect(ids(await search("oak"))).resolves.toEqual(["u_red"]);
    await expect(ids(await search("Red Oak"))).resolves.toEqual(["u_red"]);
  });

  it("matches case-insensitively and excludes the caller", async () => {
    await expect(ids(await search("ASHKET"))).resolves.toEqual(["u_ash"]);
    await expect(ids(await search("me"))).resolves.toEqual([]);
  });

  it("does not call Clerk for a query shorter than two characters", async () => {
    await expect(ids(await search("a"))).resolves.toEqual([]);
    expect(getUserList).not.toHaveBeenCalled();
  });

  it("requires a signed-in caller", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    expect((await search("ashket")).status).toBe(401);
  });
});
