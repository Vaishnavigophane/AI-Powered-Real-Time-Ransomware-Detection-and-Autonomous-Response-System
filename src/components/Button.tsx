import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  children: ReactNode;
}

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent/90 border border-accent",
  secondary: "bg-base-800 text-ink-200 hover:bg-base-700 border border-base-600",
  ghost: "bg-transparent text-ink-400 hover:text-ink-200 hover:bg-base-800 border border-transparent",
  danger: "bg-danger text-white hover:bg-danger/90 border border-danger",
};

const sizes: Record<Size, string> = {
  sm: "text-[13px] px-2.5 py-1.5 gap-1.5",
  md: "text-sm px-3.5 py-2 gap-2",
};

export default function Button({ variant = "secondary", size = "md", icon, children, className = "", ...rest }: Props) {
  return (
    <button
      className={`inline-flex items-center justify-center rounded font-medium transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
