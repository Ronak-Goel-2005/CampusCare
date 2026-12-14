"use client";

import { CheckCircle2, Clock, FileWarning, Send, XCircle } from "lucide-react";
import type { TimelineEvent } from "@/types";

function iconForAction(action: string) {
  switch (action) {
    case "approve":
      return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
    case "reject":
      return <XCircle className="h-4 w-4 text-rose-600" />;
    case "request_information":
      return <FileWarning className="h-4 w-4 text-amber-600" />;
    case "submitted":
    case "resubmitted":
      return <Send className="h-4 w-4 text-blue-600" />;
    default:
      return <Clock className="h-4 w-4 text-slate-500" />;
  }
}

export function ApplicationTimeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-600">
        No updates yet. Activity will appear here as your application moves forward.
      </p>
    );
  }
  return (
    <ol className="relative border-l-2 border-slate-200 ml-3 space-y-6 py-1">
      {events.map((ev) => (
        <li key={ev.id} className="ml-6 relative">
          <span className="absolute -left-[33px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white border border-slate-200 shadow-xs">
            {iconForAction(ev.action)}
          </span>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900">{ev.title}</h4>
              <time className="text-xs text-slate-500">
                {new Date(ev.created_at).toLocaleString()}
              </time>
            </div>
            {ev.note && <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{ev.note}</p>}
            <p className="mt-2 text-xs text-slate-400">By {ev.actor_name}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
