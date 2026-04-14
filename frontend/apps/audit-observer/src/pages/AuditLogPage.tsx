import { useState } from "react";
import { useQuery } from "react-query";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";
import type { AuditLogEntry, AuditAction } from "../../../../shared/types";

const ACTION_COLORS: Record<AuditAction, string> = {
  VOTER_REGISTERED:    "bg-green-100 text-green-800",
  VOTER_UPDATED:       "bg-blue-100 text-blue-800",
  VOTER_REJECTED:      "bg-red-100 text-red-800",
  TOKEN_ISSUED:        "bg-teal-100 text-teal-800",
  LOGIN_SUCCESS:       "bg-gray-100 text-gray-700",
  LOGIN_FAILED:        "bg-orange-100 text-orange-800",
  UNAUTHORIZED_ACCESS: "bg-red-200 text-red-900",
  PHASE_CHANGED:       "bg-purple-100 text-purple-800",
};

const ALL_ACTIONS: AuditAction[] = [
  "VOTER_REGISTERED","VOTER_UPDATED","VOTER_REJECTED","TOKEN_ISSUED",
  "LOGIN_SUCCESS","LOGIN_FAILED","UNAUTHORIZED_ACCESS","PHASE_CHANGED",
];

export default function AuditLogPage() {
  const [actionFilter, setActionFilter] = useState<string>("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(100);
  const [expanded, setExpanded] = useState<string | null>(null);

  const params = new URLSearchParams();
  if (actionFilter) params.set("action", actionFilter);
  if (fromDate)     params.set("from", new Date(fromDate).toISOString());
  if (toDate)       params.set("to", new Date(toDate).toISOString());
  params.set("limit", String(limit));

  const { data: logs = [], isLoading, isFetching, refetch } = useQuery<AuditLogEntry[]>(
    ["audit-logs", actionFilter, fromDate, toDate, limit],
    () => api.get<AuditLogEntry[]>(`/audit?${params.toString()}`),
    { refetchInterval: 20_000 }
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-medium text-gray-900">Audit log</h1>
        <div className="flex items-center gap-2">
          {isFetching && <span className="text-xs text-gray-400">Refreshing...</span>}
          <button onClick={() => refetch()}
            className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
            Refresh now
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 grid grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Action</label>
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400">
            <option value="">All actions</option>
            {ALL_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">From date</label>
          <input type="datetime-local" value={fromDate} onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">To date</label>
          <input type="datetime-local" value={toDate} onChange={(e) => setToDate(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Limit</label>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400">
            {[50, 100, 250, 500, 1000].map((n) => <option key={n} value={n}>{n} rows</option>)}
          </select>
        </div>
      </div>

      {/* Log count */}
      <p className="text-xs text-gray-500">
        Showing {logs.length} entries{actionFilter ? ` filtered by ${actionFilter}` : ""}
        &nbsp;· Auto-refreshes every 20 seconds
      </p>

      {/* Log table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No logs match your filters</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Timestamp", "Action", "Performed by", "IP address", "Details"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.map((log) => (
                <>
                  <tr key={log.id}
                    onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                    className="hover:bg-gray-50 cursor-pointer">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap font-mono text-xs">
                      {format(parseISO(log.timestamp), "yyyy-MM-dd HH:mm:ss")}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_COLORS[log.action as AuditAction] ?? "bg-gray-100 text-gray-700"}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600 font-mono text-xs">
                      {log.performed_by ? log.performed_by.slice(0, 8) + "…" : "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                      {log.ip_address ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      {log.metadata ? "Click to expand" : "—"}
                    </td>
                  </tr>
                  {expanded === log.id && log.metadata && (
                    <tr key={`${log.id}-detail`} className="bg-gray-50">
                      <td colSpan={5} className="px-6 py-3">
                        <pre className="text-xs text-gray-700 font-mono whitespace-pre-wrap">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                        <p className="text-xs text-gray-400 mt-2 font-mono">Log ID: {log.id}</p>
                        {log.target_voter_id && (
                          <p className="text-xs text-gray-400 font-mono">Voter: {log.target_voter_id}</p>
                        )}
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
