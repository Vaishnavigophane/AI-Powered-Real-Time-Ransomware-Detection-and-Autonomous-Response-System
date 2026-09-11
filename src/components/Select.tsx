import type { SelectHTMLAttributes, ReactNode } from "react";

interface Props extends SelectHTMLAttributes<HTMLSelectElement> {
  children: ReactNode;
}

export default function Select({ children, className = "", ...rest }: Props) {
  return (
    <select
      className={`rounded border border-base-600 bg-base-900 px-3 py-2 text-sm text-ink-200 focus:border-accent focus:outline-none ${className}`}
      {...rest}
    >
      {children}
    </select>
  );
}
