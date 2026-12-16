import { z } from "zod";
import { TEAM_PHOTO_PROMPT, TEAM_PHOTO_SCHEMA } from "./prompt";
import type { PhotoTeam } from "./types";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
const TIMEOUT_MS = 30_000;

/**
 * A failure with a message that is safe to show. It is always one of the fixed
 * strings in this file: no cause, no provider text and never the API key.
 */
export class TeamPhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TeamPhotoError";
  }
}

const badKey = () => new TeamPhotoError("Google rejected this API key. Check it in Google AI Studio.");
const unreadable = () => new TeamPhotoError("Gemini could not read that photo. Try a clearer photo or a screenshot.");

const name = z.string().nullish().transform((value) => value?.trim() || null);
// A missing score must not pass as a sure one.
const score = z.number().catch(0);
const points = z.number().catch(0);

const PhotoTeamSchema = z.object({
  pokemon: z.array(
    z.object({
      species: name,
      item: name,
      ability: name,
      moves: z.array(z.string()).nullish().transform((moves) => moves ?? []),
      nature: name,
      sp: z
        .object({ hp: points, atk: points, def: points, spa: points, spd: points, spe: points })
        .nullish()
        .transform((sp) => sp ?? null),
      confidence: z
        .object({
          species: score,
          item: score,
          ability: score,
          moves: z.array(score).catch([]),
          nature: score,
          sp: score,
        })
        .catch({ species: 0, item: 0, ability: 0, moves: [], nature: 0, sp: 0 }),
    }),
  ),
});

const GeminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })),
        }),
      }),
    )
    .min(1),
});

function toBase64(image: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(image);
  });
}

/**
 * Runs in the browser with the user's own key: the image and the key go straight
 * to Google, never to our server. The key is sent only in the x-goog-api-key header.
 * Returns the team as read, unchecked. Throws only `TeamPhotoError`.
 */
export async function readTeamPhoto(
  image: Blob,
  apiKey: string,
  cancel: AbortSignal,
  timeoutMs = TIMEOUT_MS,
): Promise<PhotoTeam> {
  // Anything else cannot be a key, and fetch would quote it in its own header error.
  if (!/^[\x21-\x7e]+$/.test(apiKey)) throw badKey();

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const stop = () => controller.abort();
  if (cancel.aborted) stop();
  cancel.addEventListener("abort", stop);

  let body: unknown;
  try {
    const data = await toBase64(image);
    // Cancelled or timed out while encoding: do not start a request.
    controller.signal.throwIfAborted();
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      // Never forward the key to another host.
      redirect: "error",
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          { role: "user", parts: [{ inline_data: { mime_type: image.type, data } }, { text: TEAM_PHOTO_PROMPT }] },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: TEAM_PHOTO_SCHEMA,
          maxOutputTokens: 16_384,
        },
      }),
    });
    if ([400, 401, 403].includes(response.status)) throw badKey();
    if (response.status === 429) {
      throw new TeamPhotoError("Your Gemini key hit its rate limit or quota. Try again later.");
    }
    if (!response.ok) throw new TeamPhotoError("Gemini is not available right now. Try again later.");
    body = await response.json();
  } catch (error) {
    if (error instanceof TeamPhotoError) throw error;
    if (timedOut) throw new TeamPhotoError("Reading the photo took too long. Try again.");
    if (error instanceof SyntaxError) throw unreadable();
    throw new TeamPhotoError("Could not reach Google Gemini. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
    cancel.removeEventListener("abort", stop);
  }

  const reply = GeminiResponseSchema.safeParse(body);
  if (!reply.success) throw unreadable();
  const text = reply.data.candidates[0].content.parts
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("");

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw unreadable();
  }
  const team = PhotoTeamSchema.safeParse(json);
  if (!team.success) throw unreadable();
  return team.data.pokemon.slice(0, 6);
}
