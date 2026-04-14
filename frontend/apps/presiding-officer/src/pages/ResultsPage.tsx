import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { api } from "../../../../shared/utils/apiClient";
import { useAuthStore } from "../store/authStore";

const POSITIONS = ["PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA"] as const;
const POSITION_LABELS: Record<string, string> = {
  PRESIDENT:  "President",
  GOVERNOR:   "Governor",
  SENATOR:    "Senator",
  WOMEN_REP:  "Women Representative",
  MP:         "Member of Parliament",
  MCA:        "Member of County Assembly",
};

interface Candidate { candidate_id: string; display_name: string; photo_url: string | null; votes: number; percentage: number; }
interface ResultsData { position: string; total_valid_votes: number; candidates: Candidate[]; provisional_winner: Candidate | null; status: string; }

export default function ResultsPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [selectedPos, setSelectedPos] = useState<string>("PRESIDENT");
  const [declaringPos, setDeclaringPos] = useState<string | null>(null);
  const [statement, setStatement] = useState("");
  const isChairOrComm = ["CHAIRPERSON","COMMISSIONER"].includes(user?.role ?? "");

  const { data: results, isLoading } = useQuery<ResultsData>(
    ["results", selectedPos],
    () => api.get<ResultsData>(`/election/results/${selectedPos}?tally_level=NATIONAL`),
    { refetchInterval: 30_000 }
  );

  const declare = useMutation(
    ({ position, stmt }: { position: string; stmt: string }) =>
      api.post("/election/results/declare-winner", {
        position,
        tally_level: "NATIONAL",
        official_statement: stmt,
      }),
    {
      onSuccess: () => {
        qc.invalidateQueries(["results", selectedPos]);
        setDeclaringPos(null);
        setStatement("");
      },
    }
  );

  const maxVotes = results?.candidates?.[0]?.votes ?? 1;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-medium text-gray-900">Election results</h1>

      {/* Position tabs */}
      <div className="flex gap-2 flex-wrap">
        {POSITIONS.map((pos) => (
          <button key={pos} onClick={() => setSelectedPos(pos)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              selectedPos === pos
                ? "bg-indigo-600 text-white"
                : "bg-white border border-gray-300 text-gray-600 hover:border-indigo-400"
            }`}>
            {POSITION_LABELS[pos]}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-48 text-sm text-gray-400">Loading results...</div>
      ) : !results || results.status === "NO_VERIFIED_TALLIES" ? (
        <div className="flex items-center justify-center h-48 bg-white border border-gray-200 rounded-xl">
          <p className="text-sm text-gray-400">No verified tallies available for {POSITION_LABELS[selectedPos]}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Summary */}
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-medium text-gray-900">{POSITION_LABELS[selectedPos]}</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  {results.total_valid_votes.toLocaleString()} valid votes
                </p>
              </div>
              {results.provisional_winner && (
                <div className="text-right">
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Provisional leader</p>
                  <p className="font-medium text-gray-900 mt-0.5">{results.provisional_winner.display_name}</p>
                  <p className="text-sm text-indigo-600">{results.provisional_winner.percentage}%</p>
                </div>
              )}
            </div>

            {/* Candidate bars */}
            <div className="space-y-3">
              {results.candidates.map((c, i) => (
                <div key={c.candidate_id}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      {i === 0 && (
                        <span className="text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-medium">
                          Leader
                        </span>
                      )}
                      <span className="text-sm font-medium text-gray-900">{c.display_name}</span>
                    </div>
                    <span className="text-sm text-gray-600">
                      {c.votes.toLocaleString()} ({c.percentage}%)
                    </span>
                  </div>
                  <div className="bg-gray-100 rounded-full h-2.5">
                    <div
                      className={`h-2.5 rounded-full transition-all duration-700 ${i === 0 ? "bg-indigo-600" : "bg-gray-400"}`}
                      style={{ width: `${(c.votes / maxVotes) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Winner declaration (Chairperson/Commissioner only) */}
          {isChairOrComm && results.provisional_winner && (
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <h3 className="text-sm font-medium text-gray-700 mb-3">Official declaration</h3>
              {!declaringPos ? (
                <button
                  onClick={() => setDeclaringPos(selectedPos)}
                  className="px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700"
                >
                  Declare winner for {POSITION_LABELS[selectedPos]}
                </button>
              ) : (
                <div className="space-y-3">
                  <textarea
                    value={statement}
                    onChange={(e) => setStatement(e.target.value)}
                    rows={3}
                    placeholder="Official declaration statement..."
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
                  />
                  <div className="flex gap-3">
                    <button
                      onClick={() => declare.mutate({ position: declaringPos, stmt: statement })}
                      disabled={!statement.trim() || declare.isLoading}
                      className="px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      {declare.isLoading ? "Declaring..." : "Confirm declaration"}
                    </button>
                    <button onClick={() => { setDeclaringPos(null); setStatement(""); }}
                      className="px-4 py-2 border border-gray-300 text-gray-600 text-sm rounded-lg hover:bg-gray-50">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
