import { Accessibility, BookOpen, HeartHandshake, House, Stethoscope } from "lucide-react";
import type { ServiceGuide, ServicePolicy } from "@/types";

export const SUPPORT_AREAS = {
  "mental-health": {
    label: "Mental health",
    summary: "Talk to someone about how you’re feeling, connect with other students, or get support during exams.",
    icon: HeartHandshake,
    colors: "bg-violet-50 text-violet-800",
  },
  academic: {
    label: "Academic support",
    summary: "Get help with study habits, tutoring, or coursework and assessment options.",
    icon: BookOpen,
    colors: "bg-blue-50 text-blue-800",
  },
  accessibility: {
    label: "Accessibility",
    summary: "Discuss access needs, request learning materials in an accessible format, or ask about exam arrangements.",
    icon: Accessibility,
    colors: "bg-indigo-50 text-indigo-800",
  },
  health: {
    label: "Physical health",
    summary: "Find out how to access the campus clinic, handle health-related leave, or plan your return to class.",
    icon: Stethoscope,
    colors: "bg-emerald-50 text-emerald-800",
  },
  "basic-needs": {
    label: "Food & housing",
    summary: "Find help if getting regular meals or finding a place to stay is difficult.",
    icon: House,
    colors: "bg-amber-50 text-amber-900",
  },
};

export type SupportArea = keyof typeof SUPPORT_AREAS;
export const SUPPORT_AREA_KEYS = Object.keys(SUPPORT_AREAS) as SupportArea[];

export interface SupportService {
  slug: string;
  category: SupportArea;
  name: string;
  summary: string;
  team: string;
  next_step: string;
  topics: string[];
  keywords: string[];
  guide?: ServiceGuide | null;
  policy?: ServicePolicy | null;
  active_request?: SupportRequest | null;
}

export const WELFARE_DESK_EMAIL = "welfare-desk@example.edu";

export const CONTACT_WINDOWS = {
  anytime: "No preference",
  morning: "Weekday mornings",
  afternoon: "Weekday afternoons",
};

export const SUPPORT_STATUSES = {
  submitted: {
    label: "Awaiting review",
    info: "Your request is in the Welfare Desk queue.",
    colors: "bg-blue-50 text-blue-800",
  },
  acknowledged: {
    label: "Reviewed",
    info: "The Welfare Desk has reviewed your request and can use your college email to follow up.",
    colors: "bg-violet-50 text-violet-800",
  },
  completed: {
    label: "Follow-up complete",
    info: "The Welfare Desk has closed this request. You can start another if you need more support.",
    colors: "bg-emerald-50 text-emerald-800",
  },
  withdrawn: {
    label: "Withdrawn",
    info: "You withdrew this request.",
    colors: "bg-slate-100 text-slate-700",
  },
};

export interface SupportRequest {
  id: string;
  service_slug: string;
  service_name: string;
  contact_window: keyof typeof CONTACT_WINDOWS;
  status: keyof typeof SUPPORT_STATUSES;
  created_at: string;
  updated_at: string;
}

export interface DeskRequest extends SupportRequest {
  student_email: string;
}

export const formatSupportDate = (timestamp: string) =>
  new Date(timestamp).toLocaleDateString("en-IN", { dateStyle: "medium" });
