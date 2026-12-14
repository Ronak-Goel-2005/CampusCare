"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CampusSupportCard } from "@/components/CampusSupportCard";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { apiFetch } from "@/lib/api";
import { SUPPORT_AREAS, SUPPORT_AREA_KEYS, type SupportArea, type SupportService } from "@/lib/support";

function AreaCatalogue({ area }: { area: SupportArea }) {
  const { label, summary } = SUPPORT_AREAS[area];
  const [services, setServices] = useState<SupportService[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<SupportService[]>("/support/services?category=" + area, { signal: controller.signal })
      .then((items) => { if (!controller.signal.aborted) setServices(items); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [area, attempt]);

  return (
    <>
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{label}</h1>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">{summary}</p>
      </header>
      {error ? (
        <ErrorMessage message={error} onRetry={() => { setError(""); setAttempt((value) => value + 1); }} />
      ) : services === null ? (
        <LoadingSkeleton rows={3} />
      ) : services.length === 0 ? (
        <EmptyState title="No services available" description="Browse another support area or use Find the right service for guidance." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => (
            <CampusSupportCard
              key={service.slug}
              area={area}
              href={"/support/" + service.slug}
              name={service.name}
              summary={service.summary}
              action="View service"
              serviceSlug={service.slug}
            />
          ))}
        </div>
      )}
    </>
  );
}

export default function SupportAreaPage() {
  const params = useParams<{ area: string }>();
  const area = SUPPORT_AREA_KEYS.find((key) => key === params.area);

  return (
    <AppShell>
      <div className="space-y-4">
        <Link href="/support" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All support areas
        </Link>
        {area ? <AreaCatalogue key={area} area={area} /> : (
          <EmptyState title="Support area unavailable" description="Return to all support areas to browse the available services." />
        )}
      </div>
    </AppShell>
  );
}
