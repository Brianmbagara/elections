import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "react-query";
import { api } from "../../../../shared/utils/apiClient";
import type { VoterResponse, Region, PollingStation } from "../../../../shared/types";

const schema = z.object({
  national_id: z.string().min(6, "National ID must be at least 6 characters"),
  full_name: z.string().min(2, "Full name required"),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  phone: z.string().optional(),
  region_id: z.string().uuid("Select a region"),
  polling_station_id: z.string().uuid("Select a polling station"),
});

type FormValues = z.infer<typeof schema>;

export default function RegisterVoterPage() {
  const [success, setSuccess] = useState<VoterResponse | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string>("");

  const { data: regions = [] } = useQuery<Region[]>("regions", () =>
    api.get<Region[]>("/regions?region_type=WARD")
  );

  const { data: stations = [] } = useQuery<PollingStation[]>(
    ["stations", selectedRegionId],
    () => api.get<PollingStation[]>(`/regions/${selectedRegionId}/stations`),
    { enabled: !!selectedRegionId }
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const regionId = watch("region_id");
  if (regionId !== selectedRegionId) setSelectedRegionId(regionId);

  const mutation = useMutation(
    (data: FormValues) => api.post<VoterResponse>("/voters/register", data),
    {
      onSuccess: (data) => {
        setSuccess(data);
        reset();
      },
    }
  );

  if (success) {
    return (
      <div className="max-w-lg mx-auto mt-10 p-6 bg-green-50 border border-green-200 rounded-xl">
        <h2 className="text-lg font-medium text-green-800 mb-2">Voter registered successfully</h2>
        <dl className="text-sm space-y-1 text-green-700">
          <div><dt className="inline font-medium">Voter ID: </dt><dd className="inline">{success.id}</dd></div>
          <div><dt className="inline font-medium">Token: </dt><dd className="inline font-mono">{success.blockchain_token_id}</dd></div>
          <div><dt className="inline font-medium">Status: </dt><dd className="inline">{success.status}</dd></div>
          <div><dt className="inline font-medium">Registered at: </dt><dd className="inline">{new Date(success.registered_at).toLocaleString()}</dd></div>
        </dl>
        <button
          onClick={() => setSuccess(null)}
          className="mt-4 px-4 py-2 bg-green-700 text-white rounded-lg text-sm hover:bg-green-800"
        >
          Register another voter
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-xl font-medium text-gray-900 mb-6">Register new voter</h1>

      {mutation.isError && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {(mutation.error as Error).message}
        </div>
      )}

      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <Field label="National ID" error={errors.national_id?.message}>
            <input
              {...register("national_id")}
              placeholder="e.g. 12345678"
              className={input(!!errors.national_id)}
            />
          </Field>

          <Field label="Date of birth" error={errors.date_of_birth?.message}>
            <input
              {...register("date_of_birth")}
              type="date"
              className={input(!!errors.date_of_birth)}
            />
          </Field>
        </div>

        <Field label="Full name" error={errors.full_name?.message}>
          <input
            {...register("full_name")}
            placeholder="As on national ID"
            className={input(!!errors.full_name)}
          />
        </Field>

        <Field label="Phone number (optional)" error={errors.phone?.message}>
          <input
            {...register("phone")}
            placeholder="+254 7XX XXX XXX"
            className={input(false)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Region (ward)" error={errors.region_id?.message}>
            <select {...register("region_id")} className={input(!!errors.region_id)}>
              <option value="">Select region...</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </Field>

          <Field label="Polling station" error={errors.polling_station_id?.message}>
            <select
              {...register("polling_station_id")}
              disabled={!selectedRegionId}
              className={input(!!errors.polling_station_id)}
            >
              <option value="">Select station...</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <button
          type="submit"
          disabled={mutation.isLoading}
          className="w-full py-2.5 px-4 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {mutation.isLoading ? "Registering..." : "Register voter & issue token"}
        </button>
      </form>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

function input(hasError: boolean) {
  return `w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
    hasError ? "border-red-400 bg-red-50" : "border-gray-300"
  }`;
}
