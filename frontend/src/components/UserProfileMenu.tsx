"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, LogOut, Shield, User as UserIcon } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { authLink, studentDestination } from "@/lib/navigation";

const ROLE_LABELS: Record<string, string> = {
  student: "Student",
  finance_officer: "Finance Officer",
  admin: "Administrator",
  welfare_coordinator: "Welfare Coordinator",
};

export function UserProfileMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const next = studentDestination(query ? pathname + "?" + query : pathname);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href={authLink("/login", next)}
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition sm:px-3.5"
        >
          Sign in
        </Link>
        <Link
          href={authLink("/register", next)}
          className="rounded-xl bg-blue-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition sm:px-3.5"
        >
          Register
        </Link>
      </div>
    );
  }

  const initials = user.full_name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white pl-2 pr-3 py-1.5 hover:bg-slate-50 transition"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
          {initials || "U"}
        </span>
        <span className="hidden sm:block text-left">
          <span className="block text-xs font-semibold text-slate-900 leading-tight">
            {user.full_name}
          </span>
          <span className="block text-[11px] text-slate-500 leading-tight">
            {ROLE_LABELS[user.role] || user.role}
          </span>
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white shadow-xl z-40 p-2">
          <div className="px-3 py-2 border-b border-slate-100">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.full_name}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>

          <div className="py-1">
            {user.role === "student" && (
              <Link
                href="/profile"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <UserIcon className="h-4 w-4 text-slate-400" /> My Profile
              </Link>
            )}
            {user.role === "finance_officer" && (
              <Link
                href="/staff"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Shield className="h-4 w-4 text-slate-400" /> Staff Workspace
              </Link>
            )}
            {user.role === "admin" && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Shield className="h-4 w-4 text-slate-400" /> Admin Console
              </Link>
            )}
            {user.role === "welfare_coordinator" && (
              <Link
                href="/welfare-desk"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Shield className="h-4 w-4 text-slate-400" /> Welfare Desk
              </Link>
            )}
          </div>

          <div className="border-t border-slate-100 pt-1">
            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await logout();
                router.replace("/support");
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
