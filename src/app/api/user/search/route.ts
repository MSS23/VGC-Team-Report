import { clerkDisplayName } from "@/lib/api/display-name";
import { apiGuard } from "@/lib/security/api-guard";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * The public identifiers a caller is allowed to search on: the username and the
 * name parts `clerkDisplayName` builds its label from. Clerk's `query` also
 * matches email addresses, phone numbers, web3 wallets and user ids, which made
 * this route an account-existence oracle (`?q=victim@example.com` confirmed an
 * account and handed back its display name). Clerk cannot express the narrower
 * search, so every hit is re-checked here and anything that did not match a
 * public identifier is dropped — a partial email ("victim@exa") fails the same
 * check, since it is tested against the username/name only, never the email.
 */
function matchesPublicIdentifier(
  user: { username: string | null; firstName: string | null; lastName: string | null },
  needle: string,
): boolean {
  const { username, firstName, lastName } = user;
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  return [username, firstName, lastName, fullName].some(
    (field) => !!field && field.toLowerCase().includes(needle),
  );
}

/**
 * GET /api/user/search?q=name
 * Search Clerk users by username or display name. Authenticated users only.
 * Never matches on email address or phone number — see `matchesPublicIdentifier`.
 */
export async function GET(request: Request) {
  try {
    const guard = await apiGuard(request, { rateLimit: { key: "user-search", max: 20 } });
    if (guard) return guard;

    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    if (q.length < 2) {
      return NextResponse.json({ users: [] });
    }

    const client = await clerkClient();
    const result = await client.users.getUserList({ query: q, limit: 8 });

    const needle = q.toLowerCase();
    const users = result.data
      .filter((u) => u.id !== userId) // Exclude self
      .filter((u) => matchesPublicIdentifier(u, needle)) // Never an email/phone hit
      .map((u) => ({
        id: u.id,
        name: clerkDisplayName(u, "Unknown"),
        imageUrl: u.imageUrl,
      }));

    return NextResponse.json({ users });
  } catch (e) {
    console.error("User search error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
