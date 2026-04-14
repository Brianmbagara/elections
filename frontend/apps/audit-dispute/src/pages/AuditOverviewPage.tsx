import { useQuery } from "react-query";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";

interface AuditEntry {
  id: string;
  action: string;
  performed_by: string | null;
  target_voter_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

const ACTION_BADGE: Record<string, string> = {
  WINNER_DECLARED:      "bg-green-200 text-green-900",
  TALLY_VERIFIED:       "bg-blue-100 text-blue-800",
  TALLY_SUBMITTED:      "bg-indigo-100 text-indigo-800",
  VOTE_CAST:            "bg-teal-100 text-teal-800",
  SESSION_CREATED:      "bg-gray-100 text-gray-700",
  PHASE_CHANGED:        "bg-purple-100 text-purple-800",
  CANDIDATE_APPROVED:   "bg-green-100 text-green-800",
  CANDIDATE_REJECTED:   "bg-red-100 text-red-800",
  VOTER_REGISTERED:     "bg-teal-100 text-teal-800",
  DOUBLE_VOTE_ATTEMPT:  "bg-red-200 text-red-900 font-medium",
  UNAUTHORIZED_ACCESS:  "bg-red-300 text-red-900 font-medium",
};

export default function AuditOverviewPage() {
  const { data: logs = [], isLoading } = useQuery<AuditEntry[]>(
    "audit-overview",
    () => api.get<AuditEntry[]>("/audit?limit=200"),
    { refetchInterval: 30_000 }
  );

  const { data: results } = useQuery(
    "all-results",
    () => api.get("/election/results/all/summary"),
  );

  // Compute action breakdown
  const actionCounts = logs.reduce((acc, l) => {
    acc[l.action] = (acc[l.action] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const critical = logs.filter((l) =>
    ["DOUBLE_VOTE_ATTEMPT","UNAUTHORIZED_ACCESS"].includes(l.action)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Audit overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Complete immutable audit trail — {logs.length} events loaded
          </p>
        </div>
      </div>

      {/* Critical events banner */}
      {critical.length > 0 && (
        <div className="p-4 bg-red-50 border border-red-300 rounded-xl">
          <p className="text-sm font-medium text-red-800 mb-2">
            {critical.length} critical security event{critical.length !== 1 ? "s" : ""} detected
          </p>
          <div className="space-y-1">
            {critical.slice(0, 3).map((e) => (
              <div key={e.id} className="text-xs text-red-700 font-mono">
                {format(parseISO(e.timestamp), "dd MMM HH:mm:ss")} — {e.action}
                {e.ip_address ? ` from ${e.ip_address}` : ""}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action breakdown */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Events by action</h2>
          <div className="space-y-2">
            {Object.entries(actionCounts)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
              .map(([action, count]) => (
                <div key={action} className="flex items-center justify-between">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_BADGE[action] ?? "bg-gray-100 text-gray-700"}`}>
                    {action}
                  </span>
                  <span className="text-sm text-gray-600 font-medium">{count}</span>
                </div>
              ))}
          </div>
        </div>

        {/* Results summary */}
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Election results status</h2>
          {!results ? (
            <p className="text-sm text-gray-400">Loading results...</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(results as Record<string, any>).map(([pos, data]) => (
                <div key={pos} className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">{pos}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    data.status === "VERIFIED" ? "bg-green-100 text-green-700"
                    : data.status === "NO_VERIFIED_TALLIES" ? "bg-gray-100 text-gray-500"
                    : "bg-amber-100 text-amber-700"
                  }`}>
                    {data.status === "NO_VERIFIED_TALLIES" ? "Pending" : data.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent audit log */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <p className="text-sm font-medium text-gray-700">Recent audit events</p>
          <p className="text-xs text-gray-400">Auto-refreshes every 30s</p>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading audit log...</div>
        ) : (
          <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
            {logs.slice(0, 50).map((log) => (
              <div key={log.id} className="px-5 py-3 flex items-start gap-4 hover:bg-gray-50">
                <span className={`shrink-0 mt-0.5 px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_BADGE[log.action] ?? "bg-gray-100 text-gray-700"}`}>
                  {log.action}
                </span>
                <div className="flex-1 min-w-0">
                  {log.metadata && (
                    <p className="text-xs text-gray-600 truncate">
                      {Object.entries(log.metadata).slice(0, 2).map(([k, v]) =>
                        `${k}: ${String(v).slice(0, 30)}`
                      ).join(" · ")}
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-0.5">
                    {format(parseISO(log.timestamp), "dd MMM yyyy HH:mm:ss")}
                    {log.ip_address ? ` · ${log.ip_address}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
