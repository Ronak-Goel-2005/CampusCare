"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, LockKeyhole } from "lucide-react";
import { AppShell, UrgentHelpLink } from "@/components/AppShell";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ServiceGuideContent } from "@/components/ServiceGuideContent";
import { ServicePolicyCard } from "@/components/ServicePolicyCard";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { authLink } from "@/lib/navigation";
import { serviceIcon } from "@/lib/service-icons";
import { CONTACT_WINDOWS, SUPPORT_AREAS, WELFARE_DESK_EMAIL, type SupportRequest, type SupportService } from "@/lib/support";

export default function SupportDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id;
  const [service, setService] = useState<SupportService | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [contactWindow, setContactWindow] = useState<SupportRequest["contact_window"]>("anytime");

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    setService(null);
    setLoadError("");
    apiFetch<SupportService>("/support/services/" + encodeURIComponent(slug), { signal: controller.signal })
      .then(setService)
      .catch((err: Error) => { if (!controller.signal.aborted) setLoadError(err.message); });
    return () => controller.abort();
  }, [attempt, authLoading, slug, userId]);

  useEffect(() => {
    if (!service) return;
    const section = window.location.hash.slice(1);
    if (section) document.getElementById(section)?.scrollIntoView({ block: "start" });
  }, [service]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!service || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const request = await apiFetch<SupportRequest>("/support/requests", {
        method: "POST",
        body: JSON.stringify({ service_slug: service.slug, contact_window: contactWindow }),
      });
      showToast("Your request is ready to track in My support.", "success");
      router.push("/support/requests#" + request.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not submit your request.");
      setSubmitting(false);
    }
  };

  const area = service ? SUPPORT_AREAS[service.category] : null;
  const Icon = area && serviceIcon(service?.slug, area.icon);

  return (
    <AppShell>
      <div className="space-y-6">
        <Link href={service ? "/support/areas/" + service.category : "/support"} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {area?.label ?? "All support areas"}
        </Link>
        {loadError ? (
          <ErrorMessage message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
        ) : !service || !area || !Icon ? <LoadingSkeleton rows={3} /> : (
          <>
            <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft sm:p-8">
              <span className={"inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold " + area.colors}>
                <Icon className="h-4 w-4" aria-hidden="true" /> {area.label}
              </span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">{service.name}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{service.summary}</p>
              <nav aria-label="On this page" className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-sm font-semibold text-blue-700">
                <a href="#request-support" className="hover:underline">Request support</a>
                <a href="#who-its-for" className="hover:underline">Who it’s for</a>
                {service.policy && <a href="#service-policy" className="hover:underline">Service policy</a>}
                {service.guide && (
                  <>
                    <a href="#before-you-start" className="hover:underline">Before you start</a>
                    <a href="#how-it-works" className="hover:underline">What happens next</a>
                    <a href="#service-questions" className="hover:underline">Common questions</a>
                  </>
                )}
              </nav>
            </header>

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)]">
              <div className="space-y-5">
                <section id="who-its-for" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
                  <h2 className="text-lg font-semibold text-slate-900">Who this service is for</h2>
                  <p className="mt-2 text-sm text-slate-600">Use this service if you’d like help with any of these topics.</p>
                  <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                    {service.topics.map((topic) => (
                      <li key={topic} className="flex gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" /> {topic}
                      </li>
                    ))}
                  </ul>
                  <Link href={"/support/find-service?" + new URLSearchParams({ service: service.slug })} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
                    Find the right service <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </section>
                {service.guide ? <ServiceGuideContent guide={service.guide} /> : (
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
                    <h2 className="text-lg font-semibold text-slate-900">How this service can help</h2>
                    <ul className="mt-4 space-y-3 text-sm text-slate-700">
                      {service.topics.map((topic) => (
                        <li key={topic} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> {topic}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <h3 className="text-sm font-semibold text-slate-900">What happens next</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{service.next_step}</p>
                      <p className="mt-2 text-xs font-medium text-slate-600">Support team · {service.team}</p>
                    </div>
                  </section>
                )}
                {service.policy && <ServicePolicyCard policy={service.policy} />}
              </div>

              <section id="request-support" aria-labelledby="request-heading" className="scroll-mt-24 rounded-2xl border border-blue-100 bg-blue-50/50 p-5 sm:p-6 lg:sticky lg:top-24">
                <h2 id="request-heading" className="text-lg font-semibold text-slate-900">
                  {service.slug === "student-counselling" ? "Request a counselling conversation" : "Request support"}
                </h2>
                <p className="mt-2 text-sm font-medium text-slate-700">{service.team}</p>
                <div className="mt-3 flex items-start gap-2.5 text-sm leading-relaxed text-slate-700">
                  <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  <p>The Welfare Desk receives your college email, chosen service, and preferred time. Keep personal or medical details for your conversation.</p>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  After sending a request, check My support for updates from the Welfare Desk.
                </p>

                {authLoading ? <p className="mt-5 text-sm text-slate-600">Checking your session…</p> : !user ? (
                  <Link href={authLink("/login", "/support/" + service.slug + "#request-support")} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
                    Sign in to request support <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : user.role !== "student" ? (
                  <p className="mt-4 text-sm text-slate-700">Sign in with a student account to submit a request.</p>
                ) : service.active_request ? (
                  <div className="mt-4">
                    <p className="text-sm font-medium text-slate-800">You already have an open request for this service.</p>
                    <Link href={"/support/requests#" + service.active_request.id} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
                      Track your request <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                ) : (
                  <form onSubmit={submit} className="mt-5 space-y-4">
                    <div>
                      <label htmlFor="contact-window" className="block text-sm font-semibold text-slate-800">Best time for follow-up</label>
                      <select
                        id="contact-window"
                        name="contact_window"
                        value={contactWindow}
                        onChange={(event) => setContactWindow(event.target.value as SupportRequest["contact_window"])}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"
                      >
                        {Object.entries(CONTACT_WINDOWS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </div>
                    {submitError && <ErrorMessage message={submitError} focusOnError />}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {submitting ? "Sending…" : "Send request to Welfare Desk"}
                    </button>
                    <Link href="/support/requests" className="block text-sm font-semibold text-blue-700 hover:text-blue-900">My Support Requests</Link>
                  </form>
                )}
                <a href={"mailto:" + WELFARE_DESK_EMAIL} className="mt-4 block text-sm font-semibold text-blue-700 hover:underline">
                  Email the Welfare Desk
                </a>
                {(service.category === "mental-health" || service.category === "health") && (
                  <div className="mt-5 border-t border-blue-100 pt-4"><UrgentHelpLink inline /></div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
