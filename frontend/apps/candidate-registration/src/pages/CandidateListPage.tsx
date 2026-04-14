import { useState } from "react";
import { useQuery } from "react-query";
import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";
import type { Region } from "../../../../shared/types";
import type { CandidateResponse, ElectionPosition, CandidateStatus } from "../api/types";
import { POSITION_LABELS, STATUS_COLORS } from "../api/types";

const POSITIONS = Object.keys(POSITION_LABELS) as ElectionPosition[];
const STATUSES: CandidateStatus[] = ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"];

export default function CandidateListPage() {
  const navigate = useNavigate();
  const [position, setPosition] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [regionId, setRegionId] = useState<string>("");

  const params = new URLSearchParams();
  if (position)     params.set("position", position);
  if (statusFilter) params.set("status_filter", statusFilter);
  if (regionId)     params.set("region_id", regionId);

  const { data: candidates = [], isLoading } = useQuery<CandidateResponse[]>(
    ["candidates", position, statusFilter, regionId],
    () => api.get<CandidateResponse[]>(`/candidates?${params.toString()}`),
    { refetchInterval: 30_000 }
  );

  const { data: regions = [] } = useQuery<Region[]>(
    ["regions-all"],
    () => api.get<Region[]>("/regions")
  );

  const counts = candidates.reduce(
    (acc, c) => { acc[c.status] = (acc[c.status] ?? 0) + 1; return acc; },
    {} as Record<string, number>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-medium text-gray-900">All candidates</h1>
        <p className="text-sm text-gray-500">{candidates.length} results</p>
      </div>

      {/* Summary pills */}
      <div className="flex gap-2 flex-wrap">
        {(["PENDING","APPROVED","REJECTED"] as CandidateStatus[]).map((s) => (
          <button key={s}
            onClick={() => setStatusFilter(statusFilter === s ? "" : s)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              statusFilter === s
                ? STATUS_COLORS[s] + " border-current"
                : "bg-white border-gray-300 text-gray-600 hover:border-gray-400"
            }`}>
            {s}: {counts[s] ?? 0}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Position</label>
          <select value={position} onChange={(e) => setPosition(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500">
            <option value="">All positions</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABELS[p]}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500">
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Region</label>
          <select value={regionId} onChange={(e) => setRegionId(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500">
            <option value="">All regions</option>
            {regions.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.region_type})</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading candidates...</div>
        ) : candidates.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No candidates match your filters</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Photo", "Display name", "Position", "Status", "Age eligible", "Registered"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {candidates.map((c) => (
                <tr key={c.id}
                  onClick={() => navigate(`/candidates/${c.id}`)}
                  className="hover:bg-gray-50 cursor-pointer">
                  <td className="px-4 py-3">
                    {c.photo_url ? (
                      <img src={c.photo_url} alt={c.display_name}
                        className="w-9 h-9 rounded-full object-cover" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center
                        text-teal-700 text-sm font-medium">
                        {c.display_name[0]}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">{c.display_name}</td>
                  <td className="px-4 py-3 text-gray-600">{POSITION_LABELS[c.position]}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[c.status]}`}>
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {c.meets_age_requirement === null ? (
                      <span className="text-gray-400 text-xs">—</span>
                    ) : c.meets_age_requirement ? (
                      <span className="text-green-600 text-xs">Yes</span>
                    ) : (
                      <span className="text-red-600 text-xs font-medium">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {format(parseISO(c.registered_at), "dd MMM yyyy")}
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
