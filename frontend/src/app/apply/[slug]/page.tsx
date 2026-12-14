"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { JourneyHint } from "@/components/JourneyHint";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ApplicationDetail } from "@/types";

export default function StartApplicationPage() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const slug = params?.slug;
  const checkId = searchParams.get("check_id");
  const [error, setError] = useState<string | null>(null);
  const [existingApp, setExistingApp] = useState<ApplicationDetail | null>(null);
  const studentId = user?.role === "student" ? user.id : null;

  useEffect(() => {
    if (!slug || !studentId) return;
    let active = true;

    const startOrResume = async () => {
      try {
        const mine = await apiFetch<ApplicationDetail[]>("/applications/mine");
        const activeMatch = mine.find(
          (a) =>
            a.service_slug === slug &&
            ["draft", "submitted", "under_review", "needs_information", "resubmitted"].includes(a.status)
        );
        if (activeMatch) {
          if (active) {
            if (activeMatch.status === "draft") {
              router.replace(`/applications/${activeMatch.id}`);
            } else {
              setExistingApp(activeMatch);
            }
          }
          return;
        }

        const created = await apiFetch<ApplicationDetail>("/applications", {
          method: "POST",
          body: JSON.stringify({
            service_slug: slug,
            form_data: {},
            eligibility_check_id: checkId || null,
          }),
        });
        if (active) router.replace(`/applications/${created.id}`);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not initialize application.");
      }
    };

    startOrResume();
    return () => {
      active = false;
    };
  }, [slug, checkId, router, studentId]);

  return (
    <AppShell allowedRoles={["student"]}>
      <div className="max-w-2xl mx-auto py-8">
        {existingApp ? (
          <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-soft space-y-4">
            <h1 className="text-xl font-bold text-slate-900">Active Application Found</h1>
            <p className="text-sm text-slate-600">
              You already have an active application (
              <span className="font-mono font-semibold">{existingApp.reference_number}</span>) for{" "}
              <strong>{existingApp.service_name}</strong> currently in status{" "}
              <strong>{existingApp.status_label}</strong>.
            </p>
            <JourneyHint
              happening="This scheme already has an open application."
              needToDo="Open the application to check whether an officer needs anything from you."
              next="You can track updates under the same reference number."
            />
            <Link
              href={`/applications/${existingApp.id}`}
              className="inline-flex rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Open Existing Application
            </Link>
          </div>
        ) : error ? (
          <ErrorMessage message={error} />
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Preparing your application draft...</p>
            <LoadingSkeleton rows={2} />
          </div>
        )}
      </div>
    </AppShell>
  );
}
