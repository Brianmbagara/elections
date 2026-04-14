import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../../../../shared/utils/apiClient";
import type { Region, PollingStation } from "../../../../shared/types";

const regionSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).max(50),
  region_type: z.enum(["NATIONAL", "COUNTY", "CONSTITUENCY", "WARD"]),
  parent_id: z.string().optional(),
});

const stationSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).max(50),
  capacity: z.coerce.number().min(10).max(5000),
  supports_offline: z.boolean().default(false),
});

type RegionForm = z.infer<typeof regionSchema>;
type StationForm = z.infer<typeof stationSchema>;

const TYPE_BADGE: Record<string, string> = {
  NATIONAL:      "bg-purple-100 text-purple-700",
  COUNTY:        "bg-blue-100 text-blue-700",
  CONSTITUENCY:  "bg-teal-100 text-teal-700",
  WARD:          "bg-green-100 text-green-700",
};

export default function RegionsPage() {
  const qc = useQueryClient();
  const [selectedRegion, setSelectedRegion] = useState<Region | null>(null);
  const [typeFilter, setTypeFilter] = useState("COUNTY");
  const [showRegionForm, setShowRegionForm] = useState(false);
  const [showStationForm, setShowStationForm] = useState(false);

  const { data: regions = [], isLoading } = useQuery<Region[]>(
    ["regions", typeFilter],
    () => api.get<Region[]>(`/regions?region_type=${typeFilter}`)
  );

  const { data: stations = [] } = useQuery<PollingStation[]>(
    ["stations", selectedRegion?.id],
    () => api.get<PollingStation[]>(`/regions/${selectedRegion!.id}/stations`),
    { enabled: !!selectedRegion }
  );

  const createRegion = useMutation(
    (data: RegionForm) => api.post<Region>("/regions", data),
    { onSuccess: () => { qc.invalidateQueries("regions"); setShowRegionForm(false); regionReset(); } }
  );

  const createStation = useMutation(
    (data: StationForm) => api.post<PollingStation>(`/regions/${selectedRegion!.id}/stations`, data),
    { onSuccess: () => { qc.invalidateQueries(["stations", selectedRegion?.id]); setShowStationForm(false); stationReset(); } }
  );

  const { register: rr, handleSubmit: rhs, reset: regionReset, formState: { errors: re } } = useForm<RegionForm>({ resolver: zodResolver(regionSchema) });
  const { register: sr, handleSubmit: shs, reset: stationReset, formState: { errors: se } } = useForm<StationForm>({ resolver: zodResolver(stationSchema) });

  return (
    <div className="grid grid-cols-2 gap-6 h-full">
      {/* Left: Regions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-medium text-gray-900">Regions</h1>
          <button onClick={() => setShowRegionForm(!showRegionForm)}
            className="px-3 py-1.5 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
            {showRegionForm ? "Cancel" : "Add region"}
          </button>
        </div>

        {showRegionForm && (
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-medium text-gray-700">New region</h2>
            <form onSubmit={rhs((d) => createRegion.mutate(d))} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name" error={re.name?.message}>
                  <input {...rr("name")} className={inp(!!re.name)} placeholder="e.g. Nairobi County" />
                </Field>
                <Field label="Code" error={re.code?.message}>
                  <input {...rr("code")} className={inp(!!re.code)} placeholder="e.g. NBI-001" />
                </Field>
              </div>
              <Field label="Type" error={re.region_type?.message}>
                <select {...rr("region_type")} className={inp(!!re.region_type)}>
                  {["NATIONAL","COUNTY","CONSTITUENCY","WARD"].map((t) => <option key={t}>{t}</option>)}
                </select>
              </Field>
              <button type="submit" disabled={createRegion.isLoading}
                className="w-full py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">
                {createRegion.isLoading ? "Creating..." : "Create region"}
              </button>
            </form>
          </div>
        )}

        {/* Type filter tabs */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
          {["COUNTY","CONSTITUENCY","WARD"].map((t) => (
            <button key={t} onClick={() => setTypeFilter(t)}
              className={`flex-1 py-1.5 text-xs rounded-md font-medium transition-colors ${
                typeFilter === t ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
              }`}>
              {t}
            </button>
          ))}
        </div>

        {/* Region list */}
        <div className="space-y-2">
          {isLoading ? (
            <div className="text-sm text-gray-400 text-center py-8">Loading...</div>
          ) : regions.length === 0 ? (
            <div className="text-sm text-gray-400 text-center py-8">No {typeFilter.toLowerCase()} regions yet</div>
          ) : (
            regions.map((r) => (
              <button key={r.id} onClick={() => setSelectedRegion(r)}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  selectedRegion?.id === r.id ? "border-indigo-300 bg-indigo-50" : "border-gray-200 bg-white hover:bg-gray-50"
                }`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-900">{r.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_BADGE[r.region_type]}`}>
                    {r.region_type}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5 font-mono">{r.code}</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Polling stations for selected region */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-medium text-gray-900">
            {selectedRegion ? `Stations — ${selectedRegion.name}` : "Polling stations"}
          </h2>
          {selectedRegion && (
            <button onClick={() => setShowStationForm(!showStationForm)}
              className="px-3 py-1.5 text-sm bg-teal-600 text-white rounded-lg hover:bg-teal-700">
              {showStationForm ? "Cancel" : "Add station"}
            </button>
          )}
        </div>

        {!selectedRegion && (
          <div className="flex items-center justify-center h-48 text-sm text-gray-400 border border-dashed border-gray-300 rounded-xl">
            Select a region to view its polling stations
          </div>
        )}

        {selectedRegion && showStationForm && (
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-medium text-gray-700">New polling station</h3>
            <form onSubmit={shs((d) => createStation.mutate(d))} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name" error={se.name?.message}>
                  <input {...sr("name")} className={inp(!!se.name)} />
                </Field>
                <Field label="Code" error={se.code?.message}>
                  <input {...sr("code")} className={inp(!!se.code)} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Capacity" error={se.capacity?.message}>
                  <input {...sr("capacity")} type="number" defaultValue={500} className={inp(!!se.capacity)} />
                </Field>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-sm text-gray-600">
                    <input type="checkbox" {...sr("supports_offline")} className="rounded" />
                    Offline capable
                  </label>
                </div>
              </div>
              <button type="submit" disabled={createStation.isLoading}
                className="w-full py-2 text-sm bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50">
                {createStation.isLoading ? "Creating..." : "Create station"}
              </button>
            </form>
          </div>
        )}

        {selectedRegion && (
          <div className="space-y-2">
            {stations.length === 0 ? (
              <div className="text-sm text-gray-400 text-center py-8">No stations in this region yet</div>
            ) : (
              stations.map((s) => (
                <div key={s.id} className="p-3 bg-white border border-gray-200 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-900">{s.name}</span>
                    <div className="flex items-center gap-2">
                      {s.supports_offline && (
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">Offline</span>
                      )}
                      <span className={`px-2 py-0.5 text-xs rounded-full ${s.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                        {s.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-1">
                    <p className="text-xs text-gray-500 font-mono">{s.code}</p>
                    <p className="text-xs text-gray-400">Capacity: {s.capacity}</p>
                  </div>
                </div>
              ))
            )}
          </div>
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
