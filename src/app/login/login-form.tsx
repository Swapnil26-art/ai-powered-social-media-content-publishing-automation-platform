"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LogIn, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { initials } from "@/lib/format";

type DemoAccount = { role: string; email: string; hint: string };

export function LoginForm({
  demoAccounts,
  demoPassword,
}: {
  demoAccounts: DemoAccount[];
  demoPassword: string;
}) {
  const router = useRouter();
  const [email, setEmail] = React.useState(demoAccounts[0]?.email ?? "");
  const [password, setPassword] = React.useState(demoPassword);
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/api/auth/login", { method: "POST", body: { email, password } });
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <div className="mt-7">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Work email">
          <Input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
        </Field>
        <Field label="Password">
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </Field>

        {error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-200">
            {error}
          </div>
        ) : null}

        <Button type="submit" size="lg" loading={loading} className="w-full">
          {loading ? "Signing in…" : "Sign in"}
          {!loading ? <LogIn className="h-4 w-4" /> : null}
        </Button>
      </form>

      <div className="mt-6">
        <div className="mb-2.5 flex items-center gap-3">
          <span className="h-px flex-1 bg-line" />
          <span className="text-[9px] uppercase tracking-[0.2em] text-faint">Reviewer demo accounts</span>
          <span className="h-px flex-1 bg-line" />
        </div>
        <div className="space-y-1.5">
          {demoAccounts.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => {
                setEmail(account.email);
                setPassword(demoPassword);
                setError(null);
              }}
              className="group flex w-full items-center gap-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2 text-left transition-colors hover:border-violet-500/40 hover:bg-violet-500/[0.06]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/25 bg-violet-500/10 text-[10px] font-semibold text-violet-200">
                {initials(account.role)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium text-ink">
                  {account.role} · <span className="font-normal text-muted">{account.email}</span>
                </span>
                <span className="block text-[10px] text-faint">{account.hint}</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-violet-300" />
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-[10px] text-faint">
          Password for all demo accounts: <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[10px] text-muted">{demoPassword}</code>
        </p>
      </div>
    </div>
  );
}
