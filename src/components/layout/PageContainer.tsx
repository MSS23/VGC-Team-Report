import { cn } from "@/lib/utils/cn";

/**
 * The one content column: 1024 px at most, 16 px gutters on a phone and 24 px from 640 px.
 * The rule itself is the `page-container` utility in globals.css, for elements that are not a div.
 */
export function PageContainer({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("page-container", className)} {...props} />;
}
