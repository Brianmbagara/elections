import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../../../../shared/utils/apiClient";
import type { UserRole } from "../../../../shared/types";
import { useAuthStore } from "../store/authStore";

interface SystemUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  assigned_region_id: string | null;
  assigned_station_id: string | null;
}

const ALL_ROLES: UserRole[] = [
  "REGISTRATION_OFFICER","CANDIDATE_REGISTRATION_OFFICER","PRESIDING_OFFICER",
  "DEPUTY_PRESIDING_OFFICER","POLL_CLERK","ICT_OFFICER","RETURNING_OFFICER",
  "COUNTY_ELECTION_MANAGER","REGIONAL_COORDINATOR","COMMISSIONER","OBSERVER",
];

const schema = z.object({
  username: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(8, "Minimum 8 characters"),
  role: z.enum(ALL_ROLES as [UserRole, ...UserRole[]]),
  assigned_region_id: z.string().optional(),
  assigned_station_id: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const ROLE_BADGE: Record<string, string> = {
  CHAIRPERSON: "bg-purple-100 text-purple-800",
  COMMISSIONER: "bg-blue-100 text-blue-800",
  REGIONAL_COORDINATOR: "bg-teal-100 text-teal-800",
  COUNTY_ELECTION_MANAGER: "bg-amber-100 text-amber-800",
  REGISTRATION_OFFICER: "bg-green-100 text-green-800",
  OBSERVER: "bg-gray-100 text-gray-700",
};

export default function UsersPage() {
  const { user: me } = useAuthStore();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [filterRole, setFilterRole] = useState<string>("");

  const { data: users = [], isLoading } = useQuery<SystemUser[]>(
    ["users", filterRole],
    () => api.get<SystemUser[]>(`/admin/users${filterRole ? `?role=${filterRole}` : ""}`)
  );

  const createUser = useMutation(
    (data: FormValues) => api.post<SystemUser>("/admin/users", data),
    {
      onSuccess: () => {
        qc.invalidateQueries("users");
        setShowCreate(false);
        reset();
      },
    }
  );

  const deactivate = useMutation(
    (id: string) => api.patch(`/admin/users/${id}/deactivate`, {}),
    { onSuccess: () => qc.invalidateQueries("users") }
  );

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  const canCreate = me?.role === "CHAIRPERSON" || me?.role === "COMMISSIONER";
  const canDeactivate = me?.role === "CHAIRPERSON";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-medium text-gray-900">System users</h1>
        {canCreate && (
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
          >
            {showCreate ? "Cancel" : "Add user"}
          </button>
        )}
      </div>

      {/* Create user form */}
      {showCreate && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-sm font-medium text-gray-700 mb-4">Create new system user</h2>
          {createUser.isError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {(createUser.error as Error).message}
            </div>
          )}
          <form onSubmit={handleSubmit((d) => createUser.mutate(d))} className="grid grid-cols-2 gap-4">
            <Field label="Username" error={errors.username?.message}>
              <input {...register("username")} className={inp(!!errors.username)} />
            </Field>
            <Field label="Email" error={errors.email?.message}>
              <input {...register("email")} type="email" className={inp(!!errors.email)} />
            </Field>
            <Field label="Password" error={errors.password?.message}>
              <input {...register("password")} type="password" className={inp(!!errors.password)} />
            </Field>
            <Field label="Role" error={errors.role?.message}>
              <select {...register("role")} className={inp(!!errors.role)}>
                <option value="">Select role...</option>
                {ALL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <div className="col-span-2">
              <button
                type="submit"
                disabled={createUser.isLoading}
                className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {createUser.isLoading ? "Creating..." : "Create user"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter */}
      <div className="flex items-center gap-3">
        <label className="text-sm text-gray-600">Filter by role:</label>
        <select
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All roles</option>
          {ALL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {/* Users table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No users found</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Username", "Email", "Role", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{u.username}</td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ROLE_BADGE[u.role] ?? "bg-gray-100 text-gray-700"}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${u.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                      {u.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canDeactivate && u.is_active && u.id !== me?.id && (
                      <button
                        onClick={() => deactivate.mutate(u.id)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

const inp = (err: boolean) =>
  `w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 ${err ? "border-red-400 bg-red-50" : "border-gray-300"}`;
