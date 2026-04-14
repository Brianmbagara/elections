import { useState } from "react";
import { api } from "../../../../shared/utils/apiClient";

type QueryMode = "token" | "vote_record" | "voter";

const TOKEN_STATUS_BADGE: Record<string, string> = {
  UNUSED:  "bg-green-100 text-green-800",
  USED:    "bg-blue-100 text-blue-800",
  REVOKED: "bg-red-100 text-red-800",
};

export default function BlockchainQueryPage() {
  const [mode, setMode] = useState<QueryMode>("token");
  const [queryInput, setQueryInput] = useState("");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleQuery = async () => {
    if (!queryInput.trim()) return;
    setLoading(true);
    setError("");
    setResult(null);

    try {
      if (mode === "token") {
        const data = await api.get(`/voters/token/${encodeURIComponent(queryInput.trim())}/validate`);
        setResult({ type: "token", data });
      } else if (mode === "vote_record") {
        const data = await api.get(`/election/count/tallies?tally_level=STATION`);
        // Find the tally with this vote record in it
        setResult({ type: "tally_list", data });
      } else if (mode === "voter") {
        const data = await api.get(`/voters/${queryInput.trim()}`);
        setResult({ type: "voter", data });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const MODES: { key: QueryMode; label: string; placeholder: string }[] = [
    { key: "token",       label: "Voter token",  placeholder: "TOKEN-XXXXXXXXXXXXXXXXX" },
    { key: "vote_record", label: "Vote tallies", placeholder: "Query all station tallies" },
    { key: "voter",       label: "Voter record", placeholder: "Voter UUID" },
  ];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-medium text-gray-900">Blockchain query</h1>
        <p className="text-sm text-gray-500 mt-1">
          Query the Hyperledger Fabric ledger to verify voter tokens, vote transactions,
          and registration records. All queries are logged to the audit trail.
        </p>
      </div>

      {/* Mode selector */}
      <div className="flex gap-2">
        {MODES.map((m) => (
          <button key={m.key} onClick={() => { setMode(m.key); setResult(null); setError(""); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              mode === m.key
                ? "bg-purple-600 text-white"
                : "bg-white border border-gray-300 text-gray-600 hover:border-purple-400"
            }`}>
            {m.label}
          </button>
        ))}
      </div>

      {/* Query input */}
      <div className="flex gap-2">
        <input
          value={queryInput}
          onChange={(e) => setQueryInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleQuery()}
          placeholder={MODES.find((m) => m.key === mode)?.placeholder ?? ""}
          className="flex-1 px-4 py-2.5 font-mono text-sm border border-gray-300 rounded-xl
            focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button onClick={handleQuery} disabled={loading || (!queryInput.trim() && mode !== "vote_record")}
          className="px-5 py-2.5 bg-purple-600 text-white text-sm font-medium rounded-xl
            hover:bg-purple-700 disabled:opacity-50">
          {loading ? "Querying..." : "Query ledger"}
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Results */}
      {result?.type === "token" && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700">Token record</p>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${TOKEN_STATUS_BADGE[result.data.token_status] ?? "bg-gray-100 text-gray-700"}`}>
              {result.data.token_status}
            </span>
          </div>
          <dl className="p-5 space-y-3 text-sm">
            <Row label="Token ID"       value={result.data.token_id} mono />
            <Row label="Voter status"   value={result.data.voter_status} />
            <Row label="Token status"   value={result.data.token_status} />
            <Row label="Station ID"     value={result.data.polling_station_id} mono />
            <Row label="Region ID"      value={result.data.region_id} mono />
          </dl>
          {result.data.token_status === "USED" && (
            <div className="mx-5 mb-5 p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
              This token has been consumed. The corresponding vote is permanently recorded on the
              Fabric ledger and cannot be modified.
            </div>
          )}
        </div>
      )}

      {result?.type === "voter" && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-200">
            <p className="text-sm font-medium text-gray-700">Voter registration record</p>
          </div>
          <dl className="p-5 space-y-3 text-sm">
            <Row label="Voter ID"       value={result.data.id} mono />
            <Row label="Status"         value={result.data.status} />
            <Row label="Region ID"      value={result.data.region_id} mono />
            <Row label="Station ID"     value={result.data.polling_station_id} mono />
            <Row label="Blockchain token" value={result.data.blockchain_token_id ?? "Not issued"} mono />
            <Row label="Registered at"  value={new Date(result.data.registered_at).toLocaleString()} />
          </dl>
          <div className="px-5 pb-5 text-xs text-gray-400">
            PII fields (name, DOB, national ID) are encrypted at rest with AES-256-GCM
            and cannot be retrieved through this interface.
          </div>
        </div>
      )}

      {result?.type === "tally_list" && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-200">
            <p className="text-sm font-medium text-gray-700">
              Station tally records ({result.data.length})
            </p>
          </div>
          {result.data.length === 0 ? (
            <p className="p-5 text-sm text-gray-400">No tally records found</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {["Form ref", "Position", "Valid votes", "Status"].map((h) => (
                    <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {result.data.map((t: any) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2 font-mono text-xs text-gray-600">{t.form_reference ?? "—"}</td>
                    <td className="px-4 py-2 text-gray-700">{t.position}</td>
                    <td className="px-4 py-2 text-gray-700">{t.total_valid_votes.toLocaleString()}</td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        t.status === "VERIFIED" ? "bg-green-100 text-green-700"
                        : t.status === "SUBMITTED" ? "bg-blue-100 text-blue-700"
                        : "bg-amber-100 text-amber-700"
                      }`}>{t.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Ledger integrity note */}
      <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-800 space-y-1">
        <p className="font-medium">Ledger integrity guarantee</p>
        <p>All queries return data directly from the Hyperledger Fabric ledger. Records are
        cryptographically signed and immutable — any tampering would invalidate the chain.</p>
        <p className="font-mono text-purple-600">Channel: election-channel · Chaincode: voter-token v1.0</p>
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
