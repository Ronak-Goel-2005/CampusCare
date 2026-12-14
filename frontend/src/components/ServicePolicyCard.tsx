import { BookOpen } from "lucide-react";
import type { ServicePolicy } from "@/types";

export function ServicePolicyCard({ policy }: { policy: ServicePolicy }) {
  return (
    <section id="service-policy" aria-labelledby="policy-title" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="policy-title" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <BookOpen className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
          {policy.title}
        </h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{policy.version}</span>
      </div>
      <div className="mt-5 space-y-4">
        {policy.text.trim().split(/\n\s*\n/).map((paragraph, index) => {
          const heading = /^([^:\n]{1,70}):\s+/.exec(paragraph);
          return (
            <div key={index}>
              {heading && <h3 className="mb-1 text-sm font-semibold text-slate-900">{heading[1]}</h3>}
              <p className="text-sm leading-relaxed text-slate-700">{heading ? paragraph.slice(heading[0].length) : paragraph}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
