"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ErrorMessage } from "@/components/ErrorMessage";
import { useToast } from "@/components/ToastContext";
import { useAuth } from "@/lib/auth-context";
import { authLink, studentDestination, workspaceFor } from "@/lib/navigation";

const registerSchema = z.object({
  full_name: z.string().min(2, "Enter your full name."),
  email: z.string().email("Enter a valid college email."),
  student_id: z.string().optional(),
  degree: z.string().optional(),
  branch: z.string().optional(),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const next = studentDestination(useSearchParams().get("next"));
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    try {
      await registerUser(values);
      showToast("Student account created successfully.", "success");
      router.replace(workspaceFor("student", next));
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed.");
    }
  };

  return (
    <AppShell showSidebar={false}>
      <div className="mx-auto max-w-lg py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-card">
          <div className="flex items-center gap-2.5 mb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Student Registration</h1>
              <p className="text-xs text-slate-500">Create your self-service support account</p>
            </div>
          </div>

          {serverError && (
            <div className="mb-4">
              <ErrorMessage message={serverError} />
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="full_name" className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                id="full_name"
                type="text"
                {...register("full_name")}
                placeholder="Aarav Mehta"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              {errors.full_name && <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>}
            </div>

            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700 mb-1">
                College Email *
              </label>
              <input
                id="email"
                type="email"
                {...register("email")}
                placeholder="you@college.edu"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="student_id" className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Roll / ID
                </label>
                <input
                  id="student_id"
                  type="text"
                  {...register("student_id")}
                  placeholder="CC2026-CS-101"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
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
                  placeholder="B.Tech"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="branch" className="block text-xs font-semibold text-slate-700 mb-1">
                Branch / Department
              </label>
              <input
                id="branch"
                type="text"
                {...register("branch")}
                placeholder="Computer Science"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1">
                Password (min 8 characters) *
              </label>
              <input
                id="password"
                type="password"
                {...register("password")}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {isSubmitting ? "Creating account..." : "Create Student Account"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            Already registered?{" "}
            <Link href={authLink("/login", next)} className="font-semibold text-blue-600 hover:text-blue-700">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
