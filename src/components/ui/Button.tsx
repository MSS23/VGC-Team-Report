import { cn } from "@/lib/utils/cn";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonStyle {
  variant?: ButtonVariant;
  /** sm: 44 px on a phone, 36 px from 640 px. md: 44 px. lg: 48 px. */
  size?: ButtonSize;
  className?: string;
}

interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className">, ButtonStyle {}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-foreground hover:brightness-110",
  secondary: "bg-surface text-text-primary border border-border hover:bg-surface-alt",
  ghost: "text-text-secondary hover:text-text-primary hover:bg-surface-alt",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "px-3 text-sm min-h-11 sm:min-h-9",
  md: "px-4 py-2 text-sm min-h-11",
  lg: "px-6 py-3 text-base min-h-12",
};

/** The button look, for links and other elements that act as a button. */
export function buttonClass({ variant = "primary", size = "md", className }: ButtonStyle = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap cursor-pointer transition-[background-color,color,filter,transform] duration-200 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40 disabled:cursor-not-allowed",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button className={buttonClass({ variant, size, className })} {...props} />;
}
