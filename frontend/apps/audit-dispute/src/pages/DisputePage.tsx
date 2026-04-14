import { useState } from "react";
import { useQuery } from "react-query";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";

type AuditAction =
  | "VOTER_REGISTERED" | "VOTER_UPDATED" | "VOTER_REJECTED" | "TOKEN_ISSUED"
  | "LOGIN_SUCCESS" | "LOGIN_FAILED" | "UNAUTHORIZED_ACCESS" | "PHASE_CHANGED"
  | "CANDIDATE_REGISTERED" | "CANDIDATE_APPROVED" | "CANDIDATE_REJECTED" | "CANDIDATE_UPDATED"
  | "SESSION_CREATED" | "SESSION_EXPIRED" | "SESSION_REFRESHED"
  | "VOTE_CAST" | "DOUBLE_VOTE_ATTEMPT"
  | "TALLY_SUBMITTED" | "TALLY_VERIFIED" | "TALLY_REJECTED"
  | "RESULTS_PUBLISHED" | "WINNER_DECLARED";

interface AuditEntry {
  id: string;
  action: AuditAction;
  performed_by: string | null;
  target_voter_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

const HIGH_PRIORITY: AuditAction[] = [
  "DOUBLE_VOTE_ATTEMPT","UNAUTHORIZED_ACCESS","LOGIN_FAILED",
  "VOTER_REJECTED","CANDIDATE_REJECTED","TALLY_REJECTED","PHASE_CHANGED","WINNER_DECLARED",
];

export default function DisputePage() {
  const [actionFilter, setAction] = useState<string>("");
  const [fromDate, setFrom]       = useState("");
  const [toDate, setTo]           = useState("");
  const [limit, setLimit]         = useState(500);
  const [expanded, setExpanded]   = useState<string | null>(null);
  const [showHighOnly, setHighOnly] = useState(false);

  const params = new URLSearchParams();
  if (actionFilter) params.set("action", actionFilter);
  if (fromDate)     params.set("from", new Date(fromDate).toISOString());
  if (toDate)       params.set("to", new Date(toDate).toISOString());
  params.set("limit", String(limit));

  const { data: logs = [], isLoading, isFetching, refetch } = useQuery<AuditEntry[]>(
    ["dispute-logs", actionFilter, fromDate, toDate, limit],
    () => api.get<AuditEntry[]>(`/audit?${params.toString()}`),
    { refetchInterval: 30_000 }
  );

  const displayed = showHighOnly
    ? logs.filter((l) => HIGH_PRIORITY.includes(l.action as AuditAction))
    : logs;

  const exportCSV = () => {
    const header = "id,action,performed_by,ip_address,timestamp,metadata\n";
    const rows = displayed.map((l) =>
      [l.id, l.action, l.performed_by ?? "", l.ip_address ?? "",
       l.timestamp, JSON.stringify(l.metadata ?? {}).replace(/,/g, ";")].join(",")
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `audit-export-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ACTION_COLORS: Partial<Record<AuditAction, string>> = {
    DOUBLE_VOTE_ATTEMPT:   "bg-red-200 text-red-900",
    UNAUTHORIZED_ACCESS:   "bg-red-200 text-red-900",
    LOGIN_FAILED:          "bg-orange-100 text-orange-800",
    WINNER_DECLARED:       "bg-green-200 text-green-900",
    PHASE_CHANGED:         "bg-purple-100 text-purple-800",
    VOTE_CAST:             "bg-teal-100 text-teal-800",
    TALLY_VERIFIED:        "bg-blue-100 text-blue-800",
    CANDIDATE_APPROVED:    "bg-green-100 text-green-800",
    CANDIDATE_REJECTED:    "bg-red-100 text-red-800",
    VOTER_REGISTERED:      "bg-teal-100 text-teal-800",
  };

  const ALL_ACTIONS: AuditAction[] = [
    "VOTER_REGISTERED","VOTER_UPDATED","VOTER_REJECTED","TOKEN_ISSUED",
    "LOGIN_SUCCESS","LOGIN_FAILED","UNAUTHORIZED_ACCESS","PHASE_CHANGED",
    "CANDIDATE_REGISTERED","CANDIDATE_APPROVED","CANDIDATE_REJECTED",
    "SESSION_CREATED","VOTE_CAST","DOUBLE_VOTE_ATTEMPT",
    "TALLY_SUBMITTED","TALLY_VERIFIED","TALLY_REJECTED",
    "RESULTS_PUBLISHED","WINNER_DECLARED",
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Dispute log</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {displayed.length} of {logs.length} events shown
            {isFetching && " · Refreshing..."}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCSV}
            className="px-4 py-2 border border-gray-300 text-gray-600 text-sm rounded-lg hover:bg-gray-50">
            Export CSV
          </button>
          <button onClick={() => refetch()}
            className="px-4 py-2 border border-gray-300 text-gray-600 text-sm rounded-lg hover:bg-gray-50">
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 grid grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Action</label>
          <select value={actionFilter} onChange={(e) => setAction(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400">
            <option value="">All actions</option>
            {ALL_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
          <input type="datetime-local" value={fromDate} onChange={(e) => setFrom(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
          <input type="datetime-local" value={toDate} onChange={(e) => setTo(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Limit</label>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400">
            {[100,250,500,1000].map((n) => <option key={n} value={n}>{n} rows</option>)}
          </select>
        </div>
      </div>

      {/* High-priority toggle */}
      <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer w-fit">
        <input type="checkbox" checked={showHighOnly} onChange={(e) => setHighOnly(e.target.checked)}
          className="w-4 h-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
        Show high-priority events only (disputes, security, declarations)
      </label>

      {/* Log table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading audit log...</div>
        ) : displayed.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No events match your filters</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Timestamp","Action","Performed by","IP","Details"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {displayed.map((log) => (
                <>
                  <tr key={log.id} onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                    className={`cursor-pointer ${HIGH_PRIORITY.includes(log.action) ? "bg-red-50 hover:bg-red-100" : "hover:bg-gray-50"}`}>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600 whitespace-nowrap">
                      {format(parseISO(log.timestamp), "yyyy-MM-dd HH:mm:ss")}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_COLORS[log.action] ?? "bg-gray-100 text-gray-700"}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">
                      {log.performed_by ? log.performed_by.slice(0,8) + "…" : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">{log.ip_address ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-gray-400">
                      {log.metadata ? "▶ expand" : "—"}
                    </td>
                  </tr>
                  {expanded === log.id && log.metadata && (
                    <tr key={`${log.id}-exp`} className="bg-gray-50">
                      <td colSpan={5} className="px-6 py-3">
                        <pre className="text-xs font-mono text-gray-700 whitespace-pre-wrap">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                        <p className="text-xs text-gray-400 mt-2 font-mono">Log ID: {log.id}</p>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
