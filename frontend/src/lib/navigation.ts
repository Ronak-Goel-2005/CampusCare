import type { UserRole } from "@/types";

const WORKSPACES: Record<UserRole, string> = {
  student: "/dashboard",
  welfare_coordinator: "/welfare-desk",
  finance_officer: "/staff",
  admin: "/admin",
};

const STUDENT_PAGES = /^\/(?:dashboard|profile|notifications|track|eligibility|support(?:\/areas\/[a-z-]+|\/[a-z-]+)?|(?:applications|apply|services)(?:\/[a-z0-9-]+)?(?:\/eligibility)?)$/;

export function studentDestination(next: string | null) {
  const path = next?.split(/[?#]/, 1)[0];
  return path && STUDENT_PAGES.test(path) ? next : null;
}

export function workspaceFor(role: UserRole, next: string | null = null) {
  return (role === "student" && studentDestination(next)) || WORKSPACES[role];
}

export function authLink(path: "/login" | "/register" | "/forgot-password", next?: string | null) {
  return next ? path + "?" + new URLSearchParams({ next }) : path;
}
