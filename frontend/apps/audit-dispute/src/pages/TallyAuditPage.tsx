import { useState } from "react";
import { useQuery } from "react-query";
import { api } from "../../../../shared/utils/apiClient";

const POSITIONS = ["PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA"];
const LEVELS    = ["STATION","WARD","CONSTITUENCY","COUNTY","NATIONAL"];
const POSITION_LABELS: Record<string, string> = {
  PRESIDENT: "President", GOVERNOR: "Governor", SENATOR: "Senator",
  WOMEN_REP: "Women Rep", MP: "MP", MCA: "MCA",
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

interface ResultsData {
  position: string;
  tally_level: string;
  total_valid_votes: number;
  candidates: { candidate_id: string; display_name: string; votes: number; percentage: number }[];
  provisional_winner: { display_name: string; votes: number; percentage: number } | null;
  status: string;
}

export default function TallyAuditPage() {
  const [posFilter, setPosFilter]   = useState("");
  const [levelFilter, setLevel]     = useState("");
  const [selectedTally, setSelected] = useState<string | null>(null);

  const { data: tallies = [] } = useQuery<TallySummary[]>(
    ["tallies-audit", posFilter, levelFilter],
    () => {
      const p = new URLSearchParams();
      if (posFilter)   p.set("position", posFilter);
      if (levelFilter) p.set("tally_level", levelFilter);
      return api.get<TallySummary[]>(`/election/count/tallies?${p.toString()}`);
    },
    { refetchInterval: 60_000 }
  );

  const { data: resultsAll } = useQuery(
    "results-all-audit",
    () => api.get<Record<string, ResultsData>>("/election/results/all/summary"),
  );

  const STATUS_BADGE: Record<string, string> = {
    DRAFT:     "bg-amber-100 text-amber-800",
    SUBMITTED: "bg-blue-100 text-blue-800",
    VERIFIED:  "bg-green-100 text-green-800",
    REJECTED:  "bg-red-100 text-red-800",
  };

  const verified = tallies.filter((t) => t.status === "VERIFIED").length;
  const submitted = tallies.filter((t) => t.status === "SUBMITTED").length;
  const draft = tallies.filter((t) => t.status === "DRAFT").length;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-medium text-gray-900">Tally audit</h1>

      {/* Summary pills */}
      <div className="flex gap-3 flex-wrap">
        <StatPill label="Verified" value={verified} color="green" />
        <StatPill label="Submitted" value={submitted} color="blue" />
        <StatPill label="Draft" value={draft} color="amber" />
        <StatPill label="Total" value={tallies.length} color="gray" />
      </div>

      {/* Results cross-reference */}
      {resultsAll && (
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-3">National results cross-reference</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {POSITIONS.map((pos) => {
              const r = (resultsAll as any)[pos];
              if (!r || r.status === "NO_VERIFIED_TALLIES" || r.status === "UNAVAILABLE") return (
                <div key={pos} className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs font-medium text-gray-500">{POSITION_LABELS[pos]}</p>
                  <p className="text-xs text-gray-400 mt-0.5">No verified data</p>
                </div>
              );
              return (
                <div key={pos} className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-xs font-medium text-green-800">{POSITION_LABELS[pos]}</p>
                  {r.provisional_winner && (
                    <>
                      <p className="text-xs text-green-700 mt-0.5 font-medium truncate">
                        {r.provisional_winner.display_name}
                      </p>
                      <p className="text-xs text-green-600">
                        {r.provisional_winner.percentage}% · {r.total_valid_votes.toLocaleString()} votes
                      </p>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <select value={posFilter} onChange={(e) => setPosFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500">
          <option value="">All positions</option>
          {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABELS[p]}</option>)}
        </select>
        <select value={levelFilter} onChange={(e) => setLevel(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500">
          <option value="">All levels</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </div>

      {/* Tally table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {tallies.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No tally records match filters</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Form ref", "Position", "Level", "Valid votes", "Candidates", "Status"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tallies.map((t) => (
                <tr key={t.id}
                  onClick={() => setSelected(selectedTally === t.id ? null : t.id)}
                  className="hover:bg-gray-50 cursor-pointer">
                  <td className="px-4 py-3 font-mono text-xs text-gray-600">{t.form_reference ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700">{POSITION_LABELS[t.position] ?? t.position}</td>
                  <td className="px-4 py-3 text-gray-500">{t.tally_level}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{t.total_valid_votes.toLocaleString()}</td>
                  <td className="px-4 py-3 text-gray-600">{t.candidate_count}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[t.status] ?? ""}`}>
                      {t.status}
                    </span>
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

function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
  const cls: Record<string, string> = {
    green: "bg-green-100 text-green-800", blue: "bg-blue-100 text-blue-800",
    amber: "bg-amber-100 text-amber-800", gray: "bg-gray-100 text-gray-700",
  };
  return (
    <div className={`px-4 py-2 rounded-xl text-sm font-medium ${cls[color]}`}>
      {label}: {value}
    </div>
  );
}
