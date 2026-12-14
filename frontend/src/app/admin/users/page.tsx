"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";

interface AdminUserRow {
  id: string;
  email: string;
  role: "student" | "finance_officer" | "admin" | "welfare_coordinator";
  is_active: boolean;
  full_name: string;
  student_id?: string | null;
}

export default function AdminUsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminUserRow[]>("/admin/users");
      setUsers(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRoleChange = async (u: AdminUserRow, newRole: string) => {
    try {
      await apiFetch(`/admin/users/${u.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole, is_active: u.is_active }),
      });
      showToast(`Updated ${u.full_name} to ${newRole}.`, "success");
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update role.", "error");
    }
  };

  return (
    <AppShell allowedRoles={["admin"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Users & Role Management</h1>
          <p className="text-sm text-slate-600 mt-1">
            Assign authorized Finance Officer and Administrator roles. All changes are audited.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={load} />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-soft overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{u.student_id || "—"}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.full_name}`}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                        >
                          <option value="student">student</option>
                          <option value="finance_officer">finance_officer</option>
                          <option value="welfare_coordinator">welfare_coordinator</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
