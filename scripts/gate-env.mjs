// Environment for the gate's build and smoke. `.env.local` can hold production
// secrets and Next loads it by itself; a variable already defined in the
// process (even as "") wins over the file. So every app variable is blanked and
// Clerk, without which no page renders, gets a made-up key pair.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Variable names declared in an env file. Values are never returned. */
export const envNames = (text) => [...text.matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)].map((m) => m[1]);

export function gateEnv(root, base = process.env) {
  const env = { ...base };
  const files = existsSync(root) ? readdirSync(root).filter((f) => f.startsWith(".env")) : [];
  const names = files.flatMap((f) => envNames(readFileSync(join(root, f), "utf8")));
  // Read by the code but not listed in .env.example.
  for (const name of [...names, "DATABASE_URL", "BLOB_READ_WRITE_TOKEN"]) env[name] = "";
  return {
    ...env,
    // "live" shape: a "test" key makes Clerk redirect every page to its own host.
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from("clerk.gate.invalid$").toString("base64")}`,
    CLERK_SECRET_KEY: "sk_live_placeholder",
    DISCORD_WEBHOOKS_DISABLED: "1",
    NEXT_TELEMETRY_DISABLED: "1",
  };
}
