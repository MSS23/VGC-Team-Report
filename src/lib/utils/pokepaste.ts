interface CreatePokePasteInput {
  paste: string;
  title?: string;
  author?: string;
  notes?: string;
}

/**
 * Creates a new paste on pokepast.es via our API proxy and returns the URL
 * of the resulting paste.
 */
export async function createPokePaste(input: CreatePokePasteInput): Promise<string> {
  const res = await fetch("/api/pokepaste", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Failed to create (${res.status})`);
  }
  const data = await res.json();
  if (!data.url || typeof data.url !== "string") {
    throw new Error("PokéPaste response missing url");
  }
  return data.url;
}
