"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  ClipboardList,
  Compass,
  FileCheck,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldAlert,
  Sparkles,
  User,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { authLink, workspaceFor } from "@/lib/navigation";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { UserProfileMenu } from "@/components/UserProfileMenu";
import { AIAssistantPanel } from "@/components/AIAssistantPanel";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import type { UserRole } from "@/types";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

const URGENT_HELP_CONTACT =
  process.env.NEXT_PUBLIC_URGENT_HELP_CONTACT_TEXT ||
  "Student Welfare Desk · Room 104, Admin Block · welfare-desk@example.edu";

export function UrgentHelpLink({ inline = false }: { inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useDialogFocusTrap<HTMLElement>(open, () => setOpen(false));
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={inline
          ? "inline-flex items-center gap-2 text-sm font-semibold text-rose-800 hover:underline"
          : "fixed bottom-4 right-4 z-40 inline-flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-rose-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-rose-800 shadow-lg hover:bg-rose-50 sm:px-4"}
      >
        <AlertTriangle className="h-4 w-4" />
        {inline ? "See urgent help options" : "Need urgent help?"}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-lg font-bold text-slate-900">
                Urgent help
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close urgent help"
                className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-700">
              <p>
                If you or someone else is in immediate danger, contact local emergency services now
                or go to the nearest emergency department.
              </p>
              <p>
                If you may harm yourself or cannot stay safe, reach out to a trusted person and
                local emergency support now.
              </p>
              <p>
                <strong>Urgent welfare contact:</strong> {URGENT_HELP_CONTACT}
              </p>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

const SUPPORT_NAV: NavItem[] = [
  { href: "/support", label: "Browse support", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/support/find-service", label: "Find the right service", icon: <Compass className="h-4 w-4" /> },
];

const TRACK_SUPPORT: NavItem = {
  href: "/dashboard", label: "Track my support", icon: <ClipboardList className="h-4 w-4" />,
};

const STUDENT_NAV: NavItem[] = [
  ...SUPPORT_NAV,
  TRACK_SUPPORT,
  { href: "/notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
  { href: "/assistant", label: "Policy Assistant", icon: <Sparkles className="h-4 w-4" /> },
  { href: "/profile", label: "My Profile", icon: <User className="h-4 w-4" /> },
];

const STAFF_NAV: NavItem[] = [
  { href: "/staff", label: "Staff Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/staff/queue", label: "Review Queue", icon: <ClipboardList className="h-4 w-4" /> },
  { href: "/notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
  { href: "/services", label: "Scheme Catalogue", icon: <BookOpen className="h-4 w-4" /> },
];

const WELFARE_NAV: NavItem[] = [
  { href: "/welfare-desk", label: "Welfare Desk", icon: <ClipboardList className="h-4 w-4" /> },
  { href: "/support", label: "Find Support", icon: <BookOpen className="h-4 w-4" /> },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Admin Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/admin/schemes", label: "Schemes & Rules", icon: <Settings className="h-4 w-4" /> },
  { href: "/admin/policies", label: "Policy RAG Docs", icon: <FileCheck className="h-4 w-4" /> },
  { href: "/admin/users", label: "Users & Roles", icon: <Users className="h-4 w-4" /> },
  { href: "/admin/audit", label: "Audit Logs", icon: <ShieldAlert className="h-4 w-4" /> },
  { href: "/staff/queue", label: "Review Queue", icon: <ClipboardList className="h-4 w-4" /> },
];

const PUBLIC_NAV: NavItem[] = [
  ...SUPPORT_NAV,
  { ...TRACK_SUPPORT, href: authLink("/login", TRACK_SUPPORT.href) },
  { href: "/assistant", label: "Policy Assistant", icon: <Sparkles className="h-4 w-4" /> },
];

export function AppShell({
  children,
  allowedRoles,
  showSidebar = true,
}: {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  showSidebar?: boolean;
}) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const mobileMenuRef = useDialogFocusTrap<HTMLDivElement>(mobileOpen, () => setMobileOpen(false));

  useEffect(() => {
    if (!mobileOpen) return;
    const desktopWidth = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    desktopWidth.addEventListener("change", closeOnDesktop);
    return () => desktopWidth.removeEventListener("change", closeOnDesktop);
  }, [mobileOpen]);

  const navItems = !user
    ? PUBLIC_NAV
    : user.role === "admin"
    ? ADMIN_NAV
    : user.role === "finance_officer"
    ? STAFF_NAV
    : user.role === "welfare_coordinator"
    ? WELFARE_NAV
    : STUDENT_NAV;

  const supportNavigation = !user || user.role === "student" || user.role === "welfare_coordinator";
  const onFinancialCatalogue = pathname === "/services" || pathname?.startsWith("/services/");
  const inStudentWorkspace = pathname === "/support/requests" || pathname === "/track" || pathname?.startsWith("/applications");
  const navPath = user?.role === "student" && inStudentWorkspace
    ? "/dashboard"
    : supportNavigation && (onFinancialCatalogue || pathname?.startsWith("/apply/")) ? "/support" : pathname;
  const activeNav = navItems.find((item) => navPath === item.href) ??
    navItems.find((item) => item.href !== "/" && navPath?.startsWith(item.href + "/"));

  if (allowedRoles && loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-8 max-w-5xl mx-auto">
        <LoadingSkeleton rows={4} />
        <UrgentHelpLink />
      </div>
    );
  }

  if (allowedRoles && (!user || !allowedRoles.includes(user.role))) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <ShieldAlert className="h-10 w-10 text-blue-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-900">
            {user ? "Restricted Area" : "Sign in Required"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {user
              ? `Your current account role (${user.role}) does not have permission to open this page.`
              : "Please sign in with your CampusCare account to access this workspace."}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            {!user ? (
              <Link
                href={authLink("/login", query ? pathname + "?" + query : pathname)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Go to Sign In
              </Link>
            ) : (
              <Link
                href={workspaceFor(user.role)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Return to My Workspace
              </Link>
            )}
          </div>
        </div>
        <UrgentHelpLink />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            {showSidebar && (
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-haspopup="dialog"
                aria-expanded={mobileOpen}
                className="lg:hidden rounded-lg p-1.5 sm:p-2 text-slate-600 hover:bg-slate-100 shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}
            <Link href="/" className="flex items-center gap-1.5 min-w-0 sm:gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white font-bold text-sm">
                CC
              </span>
              <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                CampusCare
              </span>
            </Link>
            {!showSidebar && (
              <nav aria-label="Primary" className="hidden md:flex items-center gap-4 ml-4 text-xs font-semibold text-slate-600">
                <Link href="/support" className="hover:text-blue-700 transition">
                  Find Support
                </Link>
                <Link href="/assistant" className="hover:text-blue-700 transition">
                  Policy Assistant
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              aria-label="Ask Policy AI"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 sm:px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask Policy AI</span>
            </button>
            <NotificationDropdown />
            <UserProfileMenu />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 sm:px-6 lg:px-8 py-6">
        {showSidebar && (
          <aside className="hidden lg:block w-60 shrink-0">
            <nav aria-label="Workspace navigation" className="sticky top-24 space-y-1 rounded-2xl border border-slate-200 bg-white p-3 shadow-soft">
              {navItems.map((item) => {
                const active = activeNav === item;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-blue-50 text-blue-700 font-semibold"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        )}

        <main className="flex-1 min-w-0 pb-20 sm:pb-6">{children}</main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div
            ref={mobileMenuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="relative w-72 max-w-full bg-white h-full overflow-y-auto p-5 shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <span className="text-lg font-bold text-slate-900">CampusCare</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Workspace navigation" className="mt-4 space-y-1 flex-1">
              {navItems.map((item) => {
                const active = activeNav === item;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active ? "bg-blue-50 text-blue-700 font-semibold" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Slide-over AI Policy Assistant */}
      {assistantOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setAssistantOpen(false)}
          />
          <div className="relative z-10 h-full w-full max-w-md">
            <AIAssistantPanel isDrawer onClose={() => setAssistantOpen(false)} />
          </div>
        </div>
      )}

      <footer className="border-t border-slate-200 bg-white pt-6 pb-20 sm:pb-6 mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
          <p>CampusCare Student Support</p>
        </div>
      </footer>
      <UrgentHelpLink />
    </div>
  );
}
