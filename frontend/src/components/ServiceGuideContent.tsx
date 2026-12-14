import { Check, ChevronDown } from "lucide-react";
import type { ServiceGuide } from "@/types";

const SECTION = "scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6";
const TITLE = "text-lg font-semibold text-slate-900";
const COPY = "mt-1 text-sm leading-relaxed text-slate-600";

export function ServiceGuideContent({ guide }: { guide: ServiceGuide }) {
  return (
    <div className="space-y-5">
      <section id="service-fit" className={SECTION}>
        <h2 className={TITLE}>When to use this service</h2>
        <dl className="mt-1 divide-y divide-slate-100">
          {guide.reasons.map(({ title, detail }) => (
            <div key={title} className="py-3 last:pb-0">
              <dt className="text-sm font-semibold text-slate-900">{title}</dt>
              <dd className={COPY}>{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="before-you-start" className={SECTION}>
        <h2 className={TITLE}>Before you start</h2>
        <ul className="mt-4 space-y-2.5">
          {guide.preparation.map((item) => (
            <li key={item} className="flex gap-2.5 text-sm leading-relaxed text-slate-700">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="how-it-works" className={SECTION}>
        <h2 className={TITLE}>What happens next</h2>
        <ol className="mt-4 space-y-4 pl-6 marker:font-semibold marker:text-blue-700">
          {guide.steps.map(({ title, detail }) => (
            <li key={title} className="pl-1 text-sm">
              <h3 className="font-semibold text-slate-900">{title}</h3>
              <p className={COPY}>{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="service-questions" className={SECTION}>
        <h2 className={TITLE}>Common questions</h2>
        <div className="mt-2 divide-y divide-slate-100">
          {guide.questions.map(({ title, detail }) => (
            <details key={title} className="group py-1">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 py-2.5 text-sm font-semibold text-slate-900 hover:text-blue-700 [&::-webkit-details-marker]:hidden">
                {title}
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="pb-3 text-sm leading-relaxed text-slate-600">{detail}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
