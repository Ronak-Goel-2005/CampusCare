"use client";

import Link from "next/link";
import { ArrowRight, Calendar, Clock, FileText, HandCoins, IndianRupee } from "lucide-react";
import { serviceIcon } from "@/lib/service-icons";
import type { ServiceItem } from "@/types";

const CATEGORY_LABELS: Record<string, string> = {
  fee_relief: "Fee Relief",
  continuity_grant: "Continuity Grant",
  fee_extension: "Fee Extension",
  financial_welfare: "Financial Welfare",
};

export function ServiceCard({ service }: { service: ServiceItem }) {
  const Icon = serviceIcon(service.slug, HandCoins);

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-soft hover:shadow-card hover:border-blue-200 transition-all">
      <div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
            <Icon className="h-4 w-4" aria-hidden="true" />
            {CATEGORY_LABELS[service.category] || "Financial support"}
          </span>
        </div>

        <h3 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
          {service.name}
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">{service.short_summary}</p>

        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{service.processing_time}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span>
              {service.required_documents?.length || 0} required{" "}
              {(service.required_documents?.length || 0) === 1 ? "document" : "documents"}
            </span>
          </div>
          {service.deadline_date && (
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>Due {service.deadline_date}</span>
            </div>
          )}
          {service.max_amount_inr !== null && service.max_amount_inr !== undefined && (
            <div className="flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>Up to ₹{service.max_amount_inr.toLocaleString("en-IN")}</span>
            </div>
          )}
        </dl>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3 pt-2">
        <Link
          href={`/services/${service.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          View details <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href={`/services/${service.slug}/eligibility`}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition"
        >
          Check eligibility
        </Link>
      </div>
    </article>
  );
}
