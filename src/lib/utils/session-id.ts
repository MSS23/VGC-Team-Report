import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

export function getSessionId(): string {
  if (typeof window === "undefined") return "";
  let id = readStorage(STORAGE_KEYS.sessionId);
  if (!id) {
    id = crypto.randomUUID();
    writeStorage(STORAGE_KEYS.sessionId, id);
  }
  return id;
}
