/**
 * The one way to write to the clipboard (ESLint rejects any other). Resolves to
 * false when the browser refuses or has no clipboard (non-HTTPS, old browsers).
 * It never rejects, so the caller must look at the answer before it says "Copied".
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    // eslint-disable-next-line no-restricted-properties -- this is the shared copy helper
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
