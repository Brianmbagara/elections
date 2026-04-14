import { useState } from "react";
import { useMutation } from "react-query";
import { api } from "../../../../shared/utils/apiClient";
import type { VoterResponse } from "../../../../shared/types";

const STATUS_COLORS: Record<string, string> = {
  VERIFIED: "bg-green-100 text-green-800",
  PENDING: "bg-yellow-100 text-yellow-800",
  REJECTED: "bg-red-100 text-red-800",
  SUSPENDED: "bg-gray-100 text-gray-700",
};

export default function VoterLookupPage() {
  const [voterId, setVoterId] = useState("");
  const [result, setResult] = useState<VoterResponse | null>(null);

  const lookup = useMutation(
    (id: string) => api.get<VoterResponse>(`/voters/${id}`),
    { onSuccess: setResult }
  );

  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-xl font-medium text-gray-900 mb-6">Voter lookup</h1>

      <div className="flex gap-2 mb-6">
        <input
          value={voterId}
          onChange={(e) => setVoterId(e.target.value)}
          placeholder="Enter voter UUID..."
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          onClick={() => voterId && lookup.mutate(voterId.trim())}
          disabled={lookup.isLoading || !voterId}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {lookup.isLoading ? "..." : "Look up"}
        </button>
      </div>

      {lookup.isError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {(lookup.error as Error).message}
        </div>
      )}

      {result && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-900">Voter record</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[result.status]}`}>
              {result.status}
            </span>
          </div>
          <dl className="text-sm space-y-2 text-gray-700">
            <Row label="Voter ID" value={result.id} mono />
            <Row label="Region ID" value={result.region_id} mono />
            <Row label="Station ID" value={result.polling_station_id} mono />
            <Row label="Blockchain token" value={result.blockchain_token_id ?? "Not issued"} mono />
            <Row label="Token issued" value={result.token_issued_at ? new Date(result.token_issued_at).toLocaleString() : "—"} />
            <Row label="Registered at" value={new Date(result.registered_at).toLocaleString()} />
          </dl>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-gray-500 shrink-0">{label}</dt>
      <dd className={`text-right break-all ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  );
}
