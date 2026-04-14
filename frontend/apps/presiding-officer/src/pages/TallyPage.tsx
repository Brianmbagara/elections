import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";
import { api } from "../../../../shared/utils/apiClient";
import { useAuthStore } from "../store/authStore";

const POSITIONS = ["PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA"] as const;
const POSITION_LABELS: Record<string, string> = {
  PRESIDENT: "President", GOVERNOR: "Governor", SENATOR: "Senator",
  WOMEN_REP: "Women Representative", MP: "Member of Parliament", MCA: "Member of County Assembly",
};

interface TallySummary {
  id: string;
  region_id: string;
  position: string;
  tally_level: string;
  total_valid_votes: number;
  candidate_count: number;
  status: string;
  form_reference: string | null;
}

export default function TallyPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const stationId = user?.assigned_station_id;
  const [selectedPos, setSelectedPos] = useState<string>("MCA");
  const [countResult, setCountResult] = useState<any>(null);

  const { data: tallies = [], isLoading } = useQuery<TallySummary[]>(
    "tallies",
    () => api.get<TallySummary[]>("/election/count/tallies"),
    { refetchInterval: 30_000 }
  );

  const countStation = useMutation(
    (position: string) =>
      api.post<any>("/election/count/station", {
        station_id: stationId,
        position,
      }),
    {
      onSuccess: (data) => {
        setCountResult(data);
        qc.invalidateQueries("tallies");
      },
    }
  );

  const verifyTally = useMutation(
    (tallyId: string) => api.patch(`/election/count/tally/${tallyId}/verify`, {}),
    { onSuccess: () => qc.invalidateQueries("tallies") }
  );

  const STATUS_BADGE: Record<string, string> = {
    DRAFT:     "bg-amber-100 text-amber-800",
    SUBMITTED: "bg-blue-100 text-blue-800",
    VERIFIED:  "bg-green-100 text-green-800",
    REJECTED:  "bg-red-100 text-red-800",
  };

  const canVerify = ["RETURNING_OFFICER","COUNTY_ELECTION_MANAGER","REGIONAL_COORDINATOR",
                     "COMMISSIONER","CHAIRPERSON"].includes(user?.role ?? "");

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-medium text-gray-900">Vote counting</h1>

      {/* Count station votes */}
      {stationId && (
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-4">Count station votes (Form 34A)</h2>
          <div className="flex gap-3 items-end flex-wrap">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Position</label>
              <select value={selectedPos} onChange={(e) => setSelectedPos(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500">
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>{POSITION_LABELS[p]}</option>
                ))}
              </select>
            </div>
            <button
              onClick={() => { setCountResult(null); countStation.mutate(selectedPos); }}
              disabled={countStation.isLoading}
              className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {countStation.isLoading ? "Counting..." : "Count votes"}
            </button>
          </div>

          {countStation.isError && (
            <p className="text-sm text-red-600 mt-3">{(countStation.error as Error).message}</p>
          )}

          {countResult && (
            <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-xl">
              <p className="text-sm font-medium text-green-800 mb-2">
                Count complete — {countResult.form_reference}
              </p>
              <dl className="text-sm space-y-1 text-green-700">
                <div><dt className="inline font-medium">Total votes cast: </dt>
                  <dd className="inline">{countResult.total_votes_cast}</dd></div>
                <div><dt className="inline font-medium">Valid votes: </dt>
                  <dd className="inline">{countResult.total_valid_votes}</dd></div>
                <div><dt className="inline font-medium">Candidates: </dt>
                  <dd className="inline">{Object.keys(countResult.candidate_tallies ?? {}).length}</dd></div>
                <div><dt className="inline font-medium">Status: </dt>
                  <dd className="inline">{countResult.status}</dd></div>
              </dl>
            </div>
          )}
        </div>
      )}

      {/* Tally records table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 bg-gray-50 border-b border-gray-200">
          <p className="text-sm font-medium text-gray-700">All tally records</p>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading tallies...</div>
        ) : tallies.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No tally records yet</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Form ref", "Position", "Level", "Valid votes", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tallies.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-600">
                    {t.form_reference ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {POSITION_LABELS[t.position] ?? t.position}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{t.tally_level}</td>
                  <td className="px-4 py-3 text-gray-700">{t.total_valid_votes.toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[t.status] ?? "bg-gray-100 text-gray-600"}`}>
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canVerify && t.status === "SUBMITTED" && (
                      <button
                        onClick={() => verifyTally.mutate(t.id)}
                        disabled={verifyTally.isLoading}
                        className="text-xs text-green-700 hover:underline disabled:opacity-50"
                      >
                        Verify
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
