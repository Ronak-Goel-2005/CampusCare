"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, HandCoins } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { apiFetch } from "@/lib/api";
import { serviceIcon } from "@/lib/service-icons";
import { SUPPORT_AREAS, SUPPORT_AREA_KEYS, WELFARE_DESK_EMAIL, type SupportService } from "@/lib/support";
import { finderServices, suggestServices, type FinderService } from "@/lib/support-finder";
import type { ServiceItem } from "@/types";

type Submission = { kind: "description" | "topic"; value: string };

function SuggestionCard({ service }: { service: FinderService }) {
  const headingId = useId();
  const area = service.category === "financial" ? null : SUPPORT_AREAS[service.category];
  const href = (area ? "/support/" : "/services/") + service.slug;
  const Icon = serviceIcon(service.slug, area?.icon ?? HandCoins);
  const colors = area?.colors ?? "bg-teal-50 text-teal-800";

  return (
    <section aria-labelledby={headingId} className="relative isolate rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:border-blue-300 hover:shadow-card sm:p-6">
      <div className="flex items-center gap-3">
        <span className={"shrink-0 rounded-lg p-2 " + colors}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <h2 id={headingId} className="text-lg font-semibold text-slate-900">
          {area ? "Suggested service" : "Suggested scheme"} · {service.name}
        </h2>
      </div>
      <p className="mt-2 text-sm text-slate-600">{service.summary}</p>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        <Link
          href={href}
          className="text-sm font-semibold text-blue-700 hover:underline after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-blue-600 focus-visible:after:ring-offset-2"
        >
          {area ? "View service details" : "View scheme details"}
        </Link>
        {area && (
          <Link href={href + "#request-support"} className="relative z-10 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
            Request support <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  );
}

export default function FindServicePage() {
  const requestedSlug = useSearchParams().get("service");
  const [catalogue, setCatalogue] = useState<{ services: FinderService[]; unavailable: string[] } | null>(null);
  const [description, setDescription] = useState("");
  const [topic, setTopic] = useState("");
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.allSettled([
      apiFetch<SupportService[]>("/support/services", options),
      apiFetch<ServiceItem[]>("/services", options),
    ]).then(([campus, financial]) => {
      if (controller.signal.aborted) return;
      const unavailable = [];
      if (campus.status === "rejected") unavailable.push("campus services");
      if (financial.status === "rejected") unavailable.push("financial schemes");
      setCatalogue({
        services: finderServices(
          campus.status === "fulfilled" ? campus.value : [],
          financial.status === "fulfilled" ? financial.value : [],
        ),
        unavailable,
      });
    });
    return () => controller.abort();
  }, [attempt]);

  const services = catalogue?.services ?? [];
  const currentService = services.find((service) => service.category !== "financial" && service.slug === requestedSlug);
  const areaOrder: FinderService["category"][] = currentService
    ? [currentService.category, ...SUPPORT_AREA_KEYS.filter((area) => area !== currentService.category), "financial"]
    : [...SUPPORT_AREA_KEYS, "financial"];
  const orderedServices = currentService
    ? [currentService, ...services.filter((service) => service !== currentService)]
    : services;
  const suggestions = submission?.kind === "description"
    ? suggestServices(submission.value, services)
    : services.filter((service) => service.category + ":" + service.slug === submission?.value);
  const displayed = catalogue !== null && submission !== null;
  const showWelfareDesk = catalogue !== null && (services.length === 0 || (displayed && suggestions.length === 0));

  function submitDescription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = description.trim();
    if (value) setSubmission({ kind: "description", value });
  }

  function submitTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmission({ kind: "topic", value: topic.slice(0, topic.lastIndexOf(":")) });
  }

  function retry() {
    setCatalogue(null);
    setAttempt((value) => value + 1);
  }

  return (
    <AppShell>
      <div className="max-w-4xl space-y-6">
        <Link href={currentService ? "/support/" + currentService.slug : "/support"} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {currentService ? currentService.name : "All support areas"}
        </Link>
        <header>
          <h1 className="text-2xl font-bold text-slate-900">Find the right service</h1>
          <p className="mt-2 text-sm text-slate-600">Describe what you need in your own words to find campus services and financial support.</p>
        </header>

        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(15rem,19rem)]">
          <div className="space-y-4">
            {catalogue === null ? <LoadingSkeleton rows={3} /> : (
              <>
                {catalogue.unavailable.length > 0 && (
                  <ErrorMessage message={"We couldn’t load " + catalogue.unavailable.join(" or ") + ". Try again or use the browse links."} onRetry={retry} />
                )}
                {services.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
                    <form onSubmit={submitDescription} className="space-y-4">
                      <div>
                        <label htmlFor="service-description" className="text-sm font-semibold text-slate-900">What would you like help with?</label>
                        <textarea
                          id="service-description"
                          name="description"
                          aria-describedby="service-description-hint"
                          rows={3}
                          maxLength={500}
                          required
                          value={description}
                          onChange={(event) => setDescription(event.target.value)}
                          placeholder="For example, I need more time to pay my fees and I’m stressed about exams."
                          className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500"
                        />
                        <p id="service-description-hint" className="mt-1 text-xs text-slate-600">A short description is enough. Your text stays in this browser.</p>
                      </div>
                      <button type="submit" disabled={!description.trim()} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                        Show suggestions
                      </button>
                    </form>
                    <details className="mt-5 border-t border-slate-100 pt-4">
                      <summary className="cursor-pointer text-sm font-semibold text-blue-700">Browse by topic instead</summary>
                      <form onSubmit={submitTopic} className="mt-3 space-y-3">
                        <div>
                          <label htmlFor="service-topic" className="text-sm font-semibold text-slate-900">Choose a topic</label>
                          <select id="service-topic" name="topic" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900" value={topic} required onChange={(event) => setTopic(event.target.value)}>
                            <option value="">Select a topic</option>
                            {areaOrder.map((area) => {
                              const options = orderedServices.filter((service) => service.category === area);
                              if (options.length === 0) return null;
                              return (
                                <optgroup key={area} label={area === "financial" ? "Financial support" : SUPPORT_AREAS[area].label}>
                                  {options.flatMap((service) => service.topics.map((item, index) => {
                                    const value = service.category + ":" + service.slug + ":" + index;
                                    return <option key={value} value={value}>{item}</option>;
                                  }))}
                                </optgroup>
                              );
                            })}
                            <option value="unsure:0">Something else or I’m not sure</option>
                          </select>
                        </div>
                        <button type="submit" className="rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                          See suggestion
                        </button>
                      </form>
                    </details>
                  </div>
                )}
              </>
            )}

            <p role="status" className="sr-only">{displayed && (suggestions.length > 0
              ? suggestions.length + (suggestions.length === 1 ? " suggestion available." : " suggestions available.")
              : "No clear match. The Welfare Desk can help.")}</p>
            {displayed && suggestions.map((service) => <SuggestionCard key={service.category + ":" + service.slug} service={service} />)}
            {showWelfareDesk && (
              <section aria-labelledby="welfare-suggestion" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
                <h2 id="welfare-suggestion" className="text-lg font-semibold text-slate-900">Start with the Welfare Desk</h2>
                <p className="mt-2 text-sm text-slate-600">
                  {services.length === 0
                    ? "The Welfare Desk can help you find a service."
                    : "We couldn’t find a clear match. Try a shorter description or ask the Welfare Desk where to start."}
                </p>
                <a href={"mailto:" + WELFARE_DESK_EMAIL} className="mt-4 inline-flex text-sm font-semibold text-blue-700 hover:underline">Email the Welfare Desk</a>
              </section>
            )}
          </div>

          <aside className="rounded-2xl border border-blue-100 bg-blue-50/50 p-5 text-sm sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">Already know where to go?</h2>
            <p className="mt-2 text-sm text-slate-600">You can go straight to any service and ask for help there.</p>
            <Link href={currentService ? "/support/" + currentService.slug + "#request-support" : "/support"} className="mt-4 inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline">
              {currentService ? "Go straight to the request" : "Browse all support areas"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/services" className="mt-3 block font-semibold text-blue-700 hover:underline">Browse financial support schemes</Link>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
