import type { Notification } from "@/hooks/useNotifications";

/** An invited report is a 404 until the invite is accepted, so an invite opens the Shared tab. */
export function notificationHref({ type, sourceShareId, sourceUserName }: Notification): string {
  if (type === "collab_invite") return "/dashboard?tab=collab";
  if (sourceShareId) return `/s/${sourceShareId}`;
  return sourceUserName ? `/creator/${sourceUserName}` : "#";
}

const OLD_INVITE_LINK = " — [View invite](/dashboard?tab=collab)";

/** Invites stored before January 2027 end with a Markdown link, which was shown as text. */
export function notificationMessage({ message }: Notification): string {
  return message.endsWith(OLD_INVITE_LINK) ? message.slice(0, -OLD_INVITE_LINK.length) : message;
}
