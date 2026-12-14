"use client";

import type { ApplicationStatus } from "@/types";

const STATUS_STYLES: Record<ApplicationStatus, { label: string; classes: string }> = {
  draft: { label: "Draft", classes: "bg-slate-100 text-slate-700 border-slate-200" },
  submitted: { label: "Submitted", classes: "bg-blue-50 text-blue-700 border-blue-200" },
  under_review: { label: "Under Review", classes: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  needs_information: { label: "More Info Needed", classes: "bg-amber-50 text-amber-800 border-amber-200" },
  resubmitted: { label: "Resubmitted", classes: "bg-sky-50 text-sky-700 border-sky-200" },
  approved: { label: "Approved", classes: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  rejected: { label: "Not Approved", classes: "bg-rose-50 text-rose-700 border-rose-200" },
  withdrawn: { label: "Withdrawn", classes: "bg-slate-100 text-slate-500 border-slate-200" },
};

export const APPLICATION_STATUS_OPTIONS = Object.entries(STATUS_STYLES).map(([value, { label }]) => ({ value, label }));

export function StatusBadge({ status }: { status: ApplicationStatus | string }) {
  const meta = STATUS_STYLES[status as ApplicationStatus] || {
    label: "In Progress",
    classes: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
