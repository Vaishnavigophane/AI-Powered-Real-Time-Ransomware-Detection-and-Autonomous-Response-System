import type { InputHTMLAttributes } from "react";

export default function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return (
    <input
      className={`w-full rounded border border-base-600 bg-base-900 px-3 py-2 text-sm text-ink-200 placeholder:text-ink-700 focus:border-accent focus:outline-none ${className}`}
      {...rest}
    />
  );
}
