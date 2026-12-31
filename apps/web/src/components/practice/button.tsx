import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface PracticeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  primary?: boolean;
}

export function PracticeButton({ primary, className, ...props }: PracticeButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "rounded-lg px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50",
        primary
          ? "bg-accent text-white hover:bg-accent/90"
          : "border border-border bg-surface-elevated text-text-primary hover:bg-surface-hover",
        className
      )}
    />
  );
}
