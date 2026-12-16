import { apiGuard } from "@/lib/security/api-guard";
import { parseTeamLink, readTextCapped } from "@/lib/utils/team-links";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

// GET https://pokebin.com/<id>/json. When encrypted, `data` is ciphertext only the creator's password opens.
const PokeBinSchema = z.discriminatedUnion("encrypted", [
  z.object({ encrypted: z.literal(true) }),
  z.object({
    encrypted: z.literal(false),
    data: z.object({ title: z.string().nullish(), content: z.string().min(1) }),
  }),
]);

const BLOCKED = "PokeBin blocked the request. Open the link, then paste the team text here instead.";
const UNREADABLE = "Couldn't read a team from PokeBin. Open the link, then paste the team text here instead.";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Proxy for PokeBin pastes, which send no CORS headers for our origin.
 *
 * GET /api/pokebin?url=https://pokebin.com/0123456789abcdef
 */
export async function GET(request: NextRequest) {
  const guard = await apiGuard(request, { rateLimit: { key: "pokebin", max: 20 } });
  if (guard) return guard;

  const link = parseTeamLink(request.nextUrl.searchParams.get("url") ?? "");
  if (link?.kind !== "pokebin") {
    return fail("Use a PokeBin link such as https://pokebin.com/0123456789abcdef", 400);
  }

  try {
    const res = await fetch(`${link.canonicalUrl}/json`, {
      headers: { "User-Agent": "VGC-Team-Report/1.0" },
      // manual: a redirect must not take the server to another host.
      redirect: "manual",
      // Not fetchWithTimeout: its timer stops at the headers, so a stalled body would hang.
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404) {
      return fail("PokeBin link not found. Check the link, or paste the team text here instead.", 404);
    }
    if (res.status === 403 || res.status === 503) return fail(BLOCKED, 502);
    if (!res.ok) return fail(UNREADABLE, 502);

    const text = await readTextCapped(res);
    if (text === null) return fail("This PokeBin paste is too large to import.", 502);

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      // An HTML page where JSON belongs is Cloudflare's challenge.
      return fail(BLOCKED, 502);
    }

    const parsed = PokeBinSchema.safeParse(json);
    if (!parsed.success) return fail(UNREADABLE, 502);
    if (parsed.data.encrypted) {
      return fail(
        "This PokeBin paste is password-protected and can't be imported. Open it on PokeBin, then copy the team text here.",
        422,
      );
    }

    const { content, title } = parsed.data.data;
    const name = title?.trim();
    return NextResponse.json({ paste: content, title: name && !/^untitled/i.test(name) ? name : null });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      return fail("PokeBin took too long to respond. Try again, or paste the team text here instead.", 504);
    }
    return fail("Couldn't reach PokeBin. Try again, or paste the team text here instead.", 502);
  }
}
