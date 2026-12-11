"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      className={cn(
        "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-faint",
        className,
      )}
      {...props}
    />
  );
}

const fieldBase =
  "w-full rounded-xl border border-line bg-panel-2/80 px-3.5 py-2.5 text-sm text-ink placeholder:text-faint/70 transition-colors focus:border-violet-500/50 focus:bg-panel-2 focus:outline-none focus:ring-2 focus:ring-violet-500/15 disabled:opacity-50";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea className={cn(fieldBase, "min-h-24 resize-y leading-relaxed", className)} {...props} />
  );
}

export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select className={cn(fieldBase, "appearance-none pr-9", className)} {...props}>
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn("w-full", className)}>
      {label ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <Label className="mb-0">{label}</Label>
          {optional ? <span className="text-[10px] text-faint">optional</span> : null}
        </div>
      ) : null}
      {children}
      {error ? (
        <p className="mt-1.5 text-[11px] text-rose-300">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group flex w-full items-start gap-3 rounded-xl border border-line bg-white/[0.015] p-3 text-left transition-colors hover:border-white/15 disabled:opacity-50"
    >
      <span
        className={cn(
          "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
          checked ? "bg-violet-500" : "bg-white/10",
        )}
      >
        <span
          className={cn(
            "h-4 w-4 rounded-full bg-white transition-transform",
            checked ? "translate-x-4" : "translate-x-0",
          )}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-[11px] leading-relaxed text-faint">{description}</span> : null}
      </span>
    </button>
  );
}

/** Chips + free text editor used for hashtags and keywords. */
export function TagInput({
  values,
  onChange,
  placeholder = "Type and press Enter",
  max = 30,
  prefix,
  disabled = false,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
  prefix?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = React.useState("");

  function commit() {
    const raw = draft
      .split(/[,\n]/)
      .map((v) => v.trim().replace(/^#+/, ""))
      .filter(Boolean);
    if (!raw.length) return;
    const next = [...values];
    for (const item of raw) {
      if (next.length >= max) break;
      if (!next.some((v) => v.toLowerCase() === item.toLowerCase())) next.push(item);
    }
    onChange(next);
    setDraft("");
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-panel-2/80 px-2.5 py-2 transition-colors focus-within:border-violet-500/50 focus-within:ring-2 focus-within:ring-violet-500/15",
        disabled && "opacity-50",
      )}
    >
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1 rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-200"
          >
            {prefix}{value}
            <button
              type="button"
              onClick={() => onChange(values.filter((v) => v !== value))}
              className="text-violet-300/70 hover:text-white disabled:pointer-events-none"
              aria-label={`Remove ${value}`}
              disabled={disabled}
            >
              ×
            </button>
          </span>
        ))}
        {values.length < max && !disabled ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                commit();
              }
              if (e.key === "Backspace" && !draft && values.length) {
                onChange(values.slice(0, -1));
              }
            }}
            onBlur={commit}
            placeholder={values.length ? "" : placeholder}
            className="min-w-[120px] flex-1 bg-transparent px-1 py-0.5 text-xs text-ink placeholder:text-faint/70 focus:outline-none"
          />
        ) : null}
      </div>
    </div>
  );
}
