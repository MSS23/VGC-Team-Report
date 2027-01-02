import { getDb } from "@/lib/db";
import { clerkDisplayName } from "@/lib/api/display-name";
import { readJsonBody } from "@/lib/api/json-body";
import { captureServerEvent } from "@/lib/posthog-server";
import { apiGuard } from "@/lib/security/api-guard";
import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { escapeHtml } from "@/lib/utils/sanitize";

const VALID_THEMES = ["rose", "ocean", "emerald", "amber", "violet", "sunset"];

const ProfileBody = z.object({
  bio: z.string().max(500).optional(),
  twitter: z.string().max(100).optional(),
  discord: z.string().max(100).optional(),
  youtube: z.string().max(100).optional(),
  isPublic: z.boolean().optional(),
  accentTheme: z.string().max(20).optional().refine(
    (v) => !v || VALID_THEMES.includes(v),
    { message: "Invalid theme" }
  ),
  avatarUrl: z.string().max(500).optional().refine(
    (v) => !v || v.startsWith("https://"),
    { message: "Avatar URL must be HTTPS" }
  ),
});

// GET: fetch current user's creator profile
export async function GET(request: Request) {
  const guard = await apiGuard(request, { rateLimit: { key: "profile-read", max: 30 } });
  if (guard) return guard;

  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const creatorName = clerkDisplayName(user, "Unknown", { emptyUsernameFallsBack: true });

    const sql = getDb();
    // VGC-253: `name` is stored at the user's own casing but matched case
    // insensitively, so rows differing only in case can both match. Prefer
    // this caller's own row, then an unclaimed legacy row, and never surface a
    // row owned by another account into their editor.
    const rows = await sql`
      SELECT bio, twitter, discord, youtube, is_public, accent_theme, avatar_url
      FROM creator_profiles
      WHERE LOWER(name) = ${creatorName.toLowerCase()}
      ORDER BY CASE WHEN user_id = ${user.id} THEN 0 WHEN user_id IS NULL THEN 1 ELSE 2 END, name
      LIMIT 1
    `;

    return NextResponse.json({
      creatorName,
      clerkImageUrl: user.imageUrl || null,
      profile: rows.length > 0 ? {
        bio: rows[0].bio || "",
        twitter: rows[0].twitter || "",
        discord: rows[0].discord || "",
        youtube: rows[0].youtube || "",
        isPublic: rows[0].is_public !== false,
        accentTheme: rows[0].accent_theme || null,
        avatarUrl: rows[0].avatar_url || "",
      } : { bio: "", twitter: "", discord: "", youtube: "", isPublic: true, accentTheme: null, avatarUrl: "" },
    });
  } catch (e) {
    console.error("Profile GET error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

// PUT: update creator profile
export async function PUT(request: Request) {
  const guard = await apiGuard(request, { rateLimit: { key: "profile-write", max: 10 } });
  if (guard) return guard;

  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const creatorName = clerkDisplayName(user, "Unknown", { emptyUsernameFallsBack: true });

    const json = await readJsonBody(request);
    if ("error" in json) return json.error;
    const parsed = ProfileBody.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

    const { bio, twitter, discord, youtube, isPublic, accentTheme, avatarUrl } = parsed.data;
    const isPublicValue = isPublic !== undefined ? isPublic : true;
    const sql = getDb();

    // VGC-253: `creatorName` comes from the Clerk display name, which the user
    // can edit freely, so the row must be bound to the account that owns it.
    // A write only lands on a row this caller already owns, or on an unclaimed
    // legacy row (user_id IS NULL) which the write then claims. A row owned by
    // someone else is left untouched and yields zero rows — which we surface as
    // a 409 instead of reporting a success that never happened.
    //
    // VGC-411: that ownership check has to be case-insensitive, because every
    // read matches LOWER(name). Binding the upsert to the exact-case `name`
    // primary key meant an attacker whose display name differed only in case
    // (`wolfey` vs `Wolfey`) hit no conflict at all: they inserted a SECOND row
    // answering the same creator page, and the read tiebreak decided whose bio
    // rendered. Update first, matching on LOWER(name) the way the reads do, and
    // only insert when no row answers the name in any casing. The stored `name`
    // keeps its original casing, so display text is unchanged. A legacy row
    // beside a row that another account owns is not claimable: the public page
    // could then show the new owner's row instead of the established one.
    const nameKey = creatorName.toLowerCase();
    let saved = await sql`
      UPDATE creator_profiles SET
        user_id = ${user.id},
        bio = ${bio ? escapeHtml(bio) : null},
        twitter = ${twitter || null},
        discord = ${discord || null},
        youtube = ${youtube || null},
        is_public = ${isPublicValue},
        accent_theme = ${accentTheme || null},
        avatar_url = ${avatarUrl || null},
        updated_at = NOW()
      WHERE LOWER(name) = ${nameKey}
        AND (user_id = ${user.id} OR (user_id IS NULL AND NOT EXISTS (
          SELECT 1 FROM creator_profiles owned
          WHERE LOWER(owned.name) = ${nameKey} AND owned.user_id <> ${user.id}
        )))
      RETURNING name
    `;

    if (saved.length === 0) {
      // Nothing of this caller's to update: either the name is free, or every
      // row answering it belongs to another account.
      // The lock makes concurrent first claims of one name wait for each other,
      // because the unique index on LOWER(name) is missing on a database that
      // still holds duplicates. Two statements: the INSERT needs a snapshot
      // taken after the lock. ON CONFLICT without a target gives a 409, not a 500.
      const results = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(hashtext(${`creator-profile:${nameKey}`}))`,
        sql`
          INSERT INTO creator_profiles (name, user_id, bio, twitter, discord, youtube, is_public, accent_theme, avatar_url, updated_at)
          SELECT ${creatorName}, ${user.id}, ${bio ? escapeHtml(bio) : null}, ${twitter || null}, ${discord || null}, ${youtube || null}, ${isPublicValue}::boolean, ${accentTheme || null}, ${avatarUrl || null}, NOW()
          WHERE NOT EXISTS (SELECT 1 FROM creator_profiles WHERE LOWER(name) = ${nameKey})
          ON CONFLICT DO NOTHING
          RETURNING name
        `,
      ]);
      saved = results[1];
    }

    if (saved.length === 0) {
      return NextResponse.json(
        { error: "That creator name already belongs to another account. Change your display name to claim a creator page." },
        { status: 409 },
      );
    }

    captureServerEvent(user.id, "profile_updated", {
      has_bio: !!bio,
      has_twitter: !!twitter,
      has_discord: !!discord,
      has_youtube: !!youtube,
      has_avatar: !!avatarUrl,
      is_public: isPublicValue,
      accent_theme: accentTheme || null,
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Profile PUT error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
