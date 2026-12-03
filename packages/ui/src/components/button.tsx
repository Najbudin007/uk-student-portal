import * as React from "react";
import { Slot } from "radix-ui";
import { cn } from "../lib/cn";

const variants = {
  primary: "bg-primary text-primary-fg shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(14_23_54/0.2)] hover:bg-primary-hover",
  secondary: "border border-border bg-bg text-text shadow-card hover:border-text/20 hover:bg-surface",
  ghost: "text-text hover:bg-surface",
  destructive: "bg-danger text-white hover:opacity-90",
  link: "text-primary underline-offset-4 hover:underline px-0 h-auto",
} as const;

const sizes = {
  sm: "h-9 px-3 text-sm gap-1.5",
  md: "h-11 px-4 text-base gap-2",
  lg: "h-12 px-6 text-base gap-2",
  icon: "h-11 w-11",
} as const;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, asChild, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";
    return (
      <Comp
        ref={ref}
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-[10px] font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-busy:opacity-100 [&_svg]:size-5 [&_svg]:shrink-0",
          variants[variant],
          sizes[size],
          className,
        )}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? children : (
          <>
            {children}
            {/* Busy: a light sweep across the button instead of a spinner. */}
            {loading && <span aria-hidden className="pointer-events-none absolute inset-0 after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.2s_var(--ease-out)_infinite] after:bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.35),transparent)] after:content-['']" />}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";
