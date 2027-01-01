import type { CopyStatus } from "@/hooks/useCopy";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";

/** Tells the reader that a copy button did not copy. Stands beside or below that button. */
export function CopyError({ status, className }: { status: CopyStatus; className?: string }) {
  const { t } = useTranslation();
  if (status !== "error") return null;
  return <p role="alert" className={cn("text-sm font-semibold text-danger", className)}>{t.copyFailed}</p>;
}
