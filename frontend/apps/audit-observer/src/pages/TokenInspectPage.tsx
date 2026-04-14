import { useState } from "react";
import { useMutation } from "react-query";
import { api } from "../../../../shared/utils/apiClient";

interface TokenValidation {
  token_id: string;
  voter_status: string;
  token_status: string;
  polling_station_id: string;
  region_id: string;
}

const TOKEN_STATUS_COLORS: Record<string, string> = {
  UNUSED:  "bg-green-100 text-green-800",
  USED:    "bg-blue-100 text-blue-800",
  REVOKED: "bg-red-100 text-red-800",
};

const VOTER_STATUS_COLORS: Record<string, string> = {
  VERIFIED:  "bg-green-100 text-green-800",
  PENDING:   "bg-amber-100 text-amber-800",
  REJECTED:  "bg-red-100 text-red-800",
  SUSPENDED: "bg-gray-100 text-gray-600",
};

export default function TokenInspectPage() {
  const [tokenId, setTokenId] = useState("");

  const validate = useMutation(
    (id: string) => api.get<TokenValidation>(`/voters/token/${encodeURIComponent(id)}/validate`)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tokenId.trim()) validate.mutate(tokenId.trim());
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-medium text-gray-900">Token inspector</h1>
        <p className="text-sm text-gray-500 mt-1">
          Query a voter's blockchain token status directly from the Hyperledger Fabric ledger.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={tokenId}
          onChange={(e) => setTokenId(e.target.value)}
          placeholder="TOKEN-XXXXXXXXXXXXXXXX"
          className="flex-1 px-3 py-2 font-mono text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button type="submit" disabled={validate.isLoading || !tokenId.trim()}
          className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50">
          {validate.isLoading ? "Querying..." : "Inspect"}
        </button>
      </form>

      {validate.isError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          {(validate.error as Error).message}
        </div>
      )}

      {validate.data && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-900">Token record</span>
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${TOKEN_STATUS_COLORS[validate.data.token_status] ?? "bg-gray-100 text-gray-700"}`}>
                Token: {validate.data.token_status}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${VOTER_STATUS_COLORS[validate.data.voter_status] ?? "bg-gray-100 text-gray-700"}`}>
                Voter: {validate.data.voter_status}
              </span>
            </div>
          </div>

          <dl className="p-5 space-y-3 text-sm">
            <Row label="Token ID" value={validate.data.token_id} mono />
            <Row label="Polling station" value={validate.data.polling_station_id} mono />
            <Row label="Region" value={validate.data.region_id} mono />
          </dl>

          {validate.data.token_status === "USED" && (
            <div className="mx-5 mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
              This token has been used to cast a vote. The vote is recorded immutably on the blockchain and cannot be changed.
            </div>
          )}
          {validate.data.token_status === "REVOKED" && (
            <div className="mx-5 mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              This token has been revoked and cannot be used to vote.
            </div>
          )}
        </div>
      )}

      <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-500 space-y-1">
        <p className="font-medium text-gray-700">Token status reference</p>
        <p><span className="font-medium text-green-700">UNUSED</span> — valid, not yet voted</p>
        <p><span className="font-medium text-blue-700">USED</span> — vote has been cast, token consumed</p>
        <p><span className="font-medium text-red-700">REVOKED</span> — registration rejected or token invalidated</p>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-gray-500 shrink-0">{label}</dt>
      <dd className={`text-right break-all ${mono ? "font-mono text-xs text-gray-700" : "text-gray-900"}`}>{value}</dd>
    </div>
  );
}
