"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ProfileData } from "@/types";

const profileSchema = z.object({
  full_name: z.string().min(2, "Full name is required."),
  student_id: z.string().optional(),
  phone: z.string().optional(),
  college: z.string().optional(),
  degree: z.string().optional(),
  branch: z.string().optional(),
  academic_year: z.string().optional(),
  current_semester: z.coerce.number().int().min(1).max(12).optional().or(z.literal("")),
  enrolled: z.boolean(),
  annual_family_income: z.coerce.number().int().min(0).optional().or(z.literal("")),
  outstanding_fees: z.coerce.number().int().min(0).optional().or(z.literal("")),
  already_received_benefit: z.boolean(),
});

type ProfileFormInput = z.input<typeof profileSchema>;
type ProfileFormValues = z.output<typeof profileSchema>;

export default function ProfilePage() {
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { enrolled: true, already_received_benefit: false },
  });

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await apiFetch<ProfileData>("/profiles/me");
      setProfile(p);
      reset({
        full_name: p.full_name || "",
        student_id: p.student_id || "",
        phone: p.phone || "",
        college: p.college || "",
        degree: p.degree || "",
        branch: p.branch || "",
        academic_year: p.academic_year || "",
        current_semester: p.current_semester ?? "",
        enrolled: p.enrolled,
        annual_family_income: p.annual_family_income ?? "",
        outstanding_fees: p.outstanding_fees ?? "",
        already_received_benefit: p.already_received_benefit,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load profile.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      const updated = await apiFetch<ProfileData>("/profiles/me", {
        method: "PUT",
        body: JSON.stringify({
          ...values,
          current_semester: values.current_semester === "" ? null : Number(values.current_semester),
          annual_family_income:
            values.annual_family_income === "" ? null : Number(values.annual_family_income),
          outstanding_fees: values.outstanding_fees === "" ? null : Number(values.outstanding_fees),
        }),
      });
      setProfile(updated);
      await refreshUser();
      setSaveMessage("Profile saved");
      showToast("Profile saved", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update profile.", "error");
    }
  };

  return (
    <AppShell allowedRoles={["student", "finance_officer", "admin"]}>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
          <p className="text-sm text-slate-600 mt-1">
            Keep your academic and eligibility details accurate. Only permitted fields are stored.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={loadProfile} />
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserCheck className="h-5 w-5 text-blue-600" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Profile Completion: {profile?.completion_percentage ?? 0}%
                  </p>
                  <p className="text-xs text-slate-500">
                    {profile?.missing_fields.length
                      ? `Missing: ${profile.missing_fields.map((m) => m.label).join(", ")}`
                      : "All recommended profile fields are complete."}
                  </p>
                </div>
              </div>
              <div className="w-32 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-blue-600"
                  style={{ width: `${profile?.completion_percentage ?? 0}%` }}
                />
              </div>
            </div>

            {saveMessage && (
              <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
                {saveMessage}
              </p>
            )}

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="full_name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="full_name"
                    type="text"
                    {...register("full_name")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                  {errors.full_name && <p className="text-xs text-rose-600 mt-1">{errors.full_name.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email (read-only)</label>
                  <input
                    type="text"
                    disabled
                    value={profile?.email || ""}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
                  />
                </div>

                <div>
                  <label htmlFor="student_id" className="block text-xs font-semibold text-slate-700 mb-1">
                    Student ID
                  </label>
                  <input
                    id="student_id"
                    type="text"
                    {...register("student_id")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    id="phone"
                    type="text"
                    {...register("phone")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="college" className="block text-xs font-semibold text-slate-700 mb-1">
                    College / Institution
                  </label>
                  <input
                    id="college"
                    type="text"
                    {...register("college")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="degree" className="block text-xs font-semibold text-slate-700 mb-1">
                    Degree
                  </label>
                  <input
                    id="degree"
                    type="text"
                    {...register("degree")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="branch" className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch
                  </label>
                  <input
                    id="branch"
                    type="text"
                    {...register("branch")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="academic_year" className="block text-xs font-semibold text-slate-700 mb-1">
                    Academic Year
                  </label>
                  <input
                    id="academic_year"
                    type="text"
                    placeholder="2025-26"
                    {...register("academic_year")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="current_semester" className="block text-xs font-semibold text-slate-700 mb-1">
                    Current Semester (1–12)
                  </label>
                  <input
                    id="current_semester"
                    type="number"
                    min={1}
                    max={12}
                    {...register("current_semester")}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Eligibility screening</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="annual_family_income" className="block text-xs font-semibold text-slate-700 mb-1">
                      Annual Family Income (INR)
                    </label>
                    <input
                      id="annual_family_income"
                      type="number"
                      min={0}
                      {...register("annual_family_income")}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="outstanding_fees" className="block text-xs font-semibold text-slate-700 mb-1">
                      Outstanding College Fees (INR)
                    </label>
                    <input
                      id="outstanding_fees"
                      type="number"
                      min={0}
                      {...register("outstanding_fees")}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-6">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" {...register("enrolled")} className="rounded border-slate-300" />
                    Currently enrolled student
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      {...register("already_received_benefit")}
                      className="rounded border-slate-300"
                    />
                    Already received Emergency Fee Relief this academic year
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {isSubmitting ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </AppShell>
  );
}
