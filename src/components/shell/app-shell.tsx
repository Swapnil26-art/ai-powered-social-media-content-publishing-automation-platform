"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Sparkles,
  FileText,
  CalendarDays,
  Activity,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  ChevronRight,
  BookOpen,
  Zap,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";

const AVATAR: Record<string, string> = {
  violet: "from-violet-500/30 to-violet-700/20 text-violet-200 border-violet-400/30",
  emerald: "from-emerald-500/30 to-emerald-700/20 text-emerald-200 border-emerald-400/30",
  amber: "from-amber-500/30 to-amber-700/20 text-amber-200 border-amber-400/30",
  sky: "from-sky-500/30 to-sky-700/20 text-sky-200 border-sky-400/30",
  rose: "from-rose-500/30 to-rose-700/20 text-rose-200 border-rose-400/30",
};

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
};

export function AppShell({
  user,
  ai,
  counters,
  children,
}: {
  user: {
    name: string;
    email: string;
    role: string;
    avatarColor: string;
    workspace: { name: string };
  };
  ai: { provider: string; model: string; offline: boolean };
  counters: { pendingApprovals: number; failedJobs: number };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  const navigation: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/posts", label: "Posts", icon: FileText },
    { href: "/calendar", label: "Calendar", icon: CalendarDays },
    {
      href: "/jobs",
      label: "Job monitor",
      icon: Activity,
      badge: counters.failedJobs || undefined,
    },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch {
      toast({ title: "Sign out failed", tone: "error" });
      setSigningOut(false);
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <Link href="/dashboard" className="focus-ring rounded-lg">
          <Brand />
        </Link>
        <button
          className="rounded-lg p-1.5 text-muted hover:bg-white/5 hover:text-ink lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4">
        <Link
          href="/compose"
          className={cn(
            "group flex h-10 items-center justify-between rounded-xl border border-violet-400/30 bg-gradient-to-r from-violet-500/20 via-violet-500/10 to-transparent px-3 text-sm font-medium text-violet-100 transition-colors hover:border-violet-400/50 hover:from-violet-500/30",
            pathname === "/compose" && "border-violet-400/60 from-violet-500/30",
          )}
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-300" />
            New AI post
          </span>
          <Plus className="h-3.5 w-3.5 text-violet-300/70 transition-transform group-hover:rotate-90" />
        </Link>
      </div>

      <nav className="mt-6 flex-1 space-y-6 overflow-y-auto px-3 pb-4 scroll-thin">
        <div>
          <p className="px-2.5 pb-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-faint">
            Workspace
          </p>
          <ul className="space-y-0.5">
            {navigation.slice(0, 4).map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </ul>
        </div>
        <div>
          <p className="px-2.5 pb-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-faint">
            Configure
          </p>
          <ul className="space-y-0.5">
            {navigation.slice(4).map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
            <li>
              <Link
                href="/docs"
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-muted transition-colors hover:bg-white/[0.05] hover:text-ink",
                  pathname === "/docs" && "bg-white/[0.06] text-ink",
                )}
              >
                <BookOpen className="h-4 w-4 shrink-0 text-faint group-hover:text-muted" />
                How it works
              </Link>
            </li>
          </ul>
        </div>

        {counters.pendingApprovals > 0 ? (
          <Link
            href="/posts?status=PENDING_APPROVAL"
            className="mx-1 flex items-center gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2.5"
          >
            <span className="flex h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="flex-1 text-[11px] leading-tight text-amber-100">
              {counters.pendingApprovals} post{counters.pendingApprovals === 1 ? "" : "s"} awaiting approval
            </span>
            <ChevronRight className="h-3 w-3 text-amber-300" />
          </Link>
        ) : null}
      </nav>

      <div className="space-y-2 border-t border-line/80 px-3 py-3">
        <Link
          href="/settings"
          className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2.5 transition-colors hover:border-white/15"
        >
          <span
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-lg border bg-gradient-to-br",
              ai.offline
                ? "border-amber-400/30 from-amber-500/20 to-amber-700/10 text-amber-200"
                : "border-emerald-400/30 from-emerald-500/20 to-emerald-700/10 text-emerald-200",
            )}
          >
            <Zap className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink">
              <span className={cn("h-1.5 w-1.5 rounded-full", ai.offline ? "bg-amber-400" : "bg-emerald-400")} />
              {ai.offline ? "Offline copywriter" : `${ai.provider} live`}
            </span>
            <span className="block truncate text-[10px] text-faint">{ai.model}</span>
          </span>
        </Link>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
            aria-expanded={menuOpen}
          >
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg border bg-gradient-to-br text-[11px] font-semibold",
                AVATAR[user.avatarColor] ?? AVATAR.violet,
              )}
            >
              {initials(user.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium text-ink">{user.name}</span>
              <span className="block truncate text-[10px] text-faint">
                {user.role.charAt(0) + user.role.slice(1).toLowerCase()} · {user.workspace.name}
              </span>
            </span>
          </button>

          {menuOpen ? (
            <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-xl border border-line bg-panel-solid shadow-2xl">
              <div className="border-b border-line px-3 py-2.5">
                <p className="truncate text-[11px] font-medium text-ink">{user.email}</p>
                <p className="text-[10px] text-faint">Signed in with a secure session cookie</p>
              </div>
              <button
                onClick={signOut}
                disabled={signingOut}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[11px] text-rose-300 transition-colors hover:bg-rose-500/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line/80 bg-canvas/85 px-4 backdrop-blur-xl lg:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 text-muted hover:bg-white/5 hover:text-ink"
          aria-label="Open menu"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>
        <Brand compact />
        <Link href="/compose" className="rounded-lg p-2 text-violet-300 hover:bg-white/5" aria-label="New post">
          <Plus className="h-4.5 w-4.5" />
        </Link>
      </header>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-line/80 bg-canvas/70 backdrop-blur-xl lg:block">
        {sidebar}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] border-r border-line bg-canvas/95 backdrop-blur-xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <main className="lg:pl-[260px]">
        <div className="mx-auto min-h-screen w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  return (
    <li>
      <Link
        href={item.href}
        className={cn(
          "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors",
          active
            ? "bg-white/[0.07] font-medium text-ink"
            : "text-muted hover:bg-white/[0.05] hover:text-ink",
        )}
      >
        {active ? (
          <span className="absolute -left-3 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-violet-400" />
        ) : null}
        <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-violet-300" : "text-faint group-hover:text-muted")} />
        <span className="flex-1">{item.label}</span>
        {item.badge ? (
          <span className="rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-rose-300">
            {item.badge}
          </span>
        ) : null}
      </Link>
    </li>
  );
}
