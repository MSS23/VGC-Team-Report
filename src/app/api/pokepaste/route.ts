import { apiGuard } from "@/lib/security/api-guard";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { readJsonBody } from "@/lib/api/json-body";
import { parseTeamLink, readTextCapped } from "@/lib/utils/team-links";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const PokePasteCreateSchema = z.object({
  paste: z.string().min(1).max(50_000),
  title: z.string().max(200).optional(),
  author: z.string().max(200).optional(),
  notes: z.string().max(5_000).optional(),
});

const blocked = () =>
  NextResponse.json(
    { error: "PokePaste blocked the request, or this paste is private. Paste the team text here instead." },
    { status: 502 }
  );

/**
 * Proxy endpoint for fetching PokéPaste content.
 * Returns the raw paste text and the page title (team name).
 *
 * GET /api/pokepaste?url=https://pokepast.es/abc123
 */
export async function GET(request: NextRequest) {
  const guard = await apiGuard(request, { rateLimit: { key: "pokepaste", max: 20 } });
  if (guard) return guard;

  const link = parseTeamLink(request.nextUrl.searchParams.get("url") ?? "");
  if (link?.kind !== "pokepaste") {
    return NextResponse.json(
      { error: "Use a PokePaste link such as https://pokepast.es/abc123" },
      { status: 400 }
    );
  }

  // Each request gets its own 5s limit.
  const get = (url: string) =>
    fetch(url, {
      headers: { "User-Agent": "VGC-Team-Report/1.0" },
      // manual: a redirect must not take the server to another host.
      redirect: "manual",
      // Not fetchWithTimeout: its timer stops at the headers, so a stalled body would hang.
      signal: AbortSignal.timeout(5000),
    });

  try {
    // The HTML page only supplies the title, so it loads alongside and its failure costs just the title.
    const htmlPromise = get(link.canonicalUrl)
      .then((res) => (res.ok ? readTextCapped(res) : null))
      .catch(() => null);
    const rawRes = await get(`${link.canonicalUrl}/raw`);

    if (rawRes.status === 404) {
      return NextResponse.json(
        { error: "PokePaste link not found. Check the link, or paste the team text here instead." },
        { status: 404 }
      );
    }
    if ([401, 403, 503].includes(rawRes.status)) return blocked();
    if (!rawRes.ok) {
      return NextResponse.json(
        { error: `PokePaste returned ${rawRes.status}. Try again, or paste the team text here instead.` },
        { status: 502 }
      );
    }

    const text = await readTextCapped(rawRes);
    if (text === null) {
      return NextResponse.json({ error: "This PokePaste is too large to import." }, { status: 502 });
    }
    // A web page where the raw team belongs is a login or bot-check page.
    if (/^\s*<(?:!doctype|html)/i.test(text)) return blocked();

    // Extract title from HTML page
    let title: string | null = null;
    const html = await htmlPromise;
    if (html) {
      const titleMatch = html.match(/<h1>(.*?)<\/h1>/i) ?? html.match(/<title>(.*?)<\/title>/i);
      if (titleMatch) {
        // Decode HTML entities (&#39; → ', &amp; → &, etc.)
        const raw = titleMatch[1]
          .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
          .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .trim();
        // Only use if it's not a generic/empty title
        if (raw && raw.toLowerCase() !== "untitled" && raw !== "pokepast.es") {
          title = raw;
        }
      }
    }

    return NextResponse.json({ paste: text, title });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      return NextResponse.json({ error: "PokePaste took too long to respond. Try again, or paste the team text here instead." }, { status: 504 });
    }
    return NextResponse.json(
      { error: "Couldn't reach PokePaste. Try again, or paste the team text here instead." },
      { status: 502 }
    );
  }
}

/**
 * Creates a new paste on pokepast.es and returns the resulting URL.
 *
 * POST /api/pokepaste
 * Body: { paste: string, title?: string, author?: string, notes?: string }
 * Response: { url: string }
 */
export async function POST(request: NextRequest) {
  const guard = await apiGuard(request, { rateLimit: { key: "pokepaste-create", max: 20 } });
  if (guard) return guard;

  const json = await readJsonBody(request);
  if ("error" in json) return json.error;

  const parsed = PokePasteCreateSchema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const { paste, title, author, notes } = parsed.data;

  // pokepast.es's parser splits Pokemon blocks on blank CRLF lines —
  // browsers normalize textarea content to CR+LF before form submit per
  // the HTML spec, so their server assumes that encoding. With bare LF
  // line endings the entire paste collapses into a single Pokemon block
  // and every sprite resolves to 0-0.png (unknown). Normalize to CRLF
  // here so we match what a browser form submission would send.
  const crlfPaste = paste.replace(/\r\n?|\n/g, "\r\n");
  const form = new URLSearchParams();
  form.set("paste", crlfPaste);
  if (title) form.set("title", title);
  if (author) form.set("author", author);
  if (notes) form.set("notes", notes);

  try {
    const res = await fetchWithTimeout("https://pokepast.es/create", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "VGC-Team-Report/1.0",
      },
      body: form.toString(),
      redirect: "manual",
    }, 8000);

    // pokepast.es responds with 302 Location: /<id> on success
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (location) {
        const url = location.startsWith("http")
          ? location
          : `https://pokepast.es${location.startsWith("/") ? "" : "/"}${location}`;
        return NextResponse.json({ url });
      }
    }

    // Some variants return HTML on 200 — try to extract the canonical URL
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/https:\/\/pokepast\.es\/[A-Za-z0-9]+/);
      if (match) {
        return NextResponse.json({ url: match[0] });
      }
    }

    return NextResponse.json(
      { error: `PokéPaste returned ${res.status}` },
      { status: 502 }
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json({ error: "Request timed out" }, { status: 504 });
    }
    return NextResponse.json(
      { error: "Failed to create PokéPaste" },
      { status: 502 }
    );
  }
}
