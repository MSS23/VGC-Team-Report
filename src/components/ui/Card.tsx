import { cn } from "@/lib/utils/cn";

interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside" | "li";
  /** 12 px padding instead of 16 px on a phone and 24 px from 640 px. */
  compact?: boolean;
}

/** A static surface. It has no hover or press effect, because it is not a control. */
export function Card({ as: Tag = "div", compact = false, className, ...props }: CardProps) {
  return (
    <Tag
      className={cn("bg-surface rounded-xl border border-border", compact ? "p-3" : "p-4 sm:p-6", className)}
      {...props}
    />
  );
}
