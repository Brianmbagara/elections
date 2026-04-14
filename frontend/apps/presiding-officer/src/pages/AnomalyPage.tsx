import { useQuery, useMutation, useQueryClient } from "react-query";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";
import { useAuthStore } from "../store/authStore";

interface AnomalyEvent {
  id: string;
  anomaly_type: string;
  polling_station_id: string | null;
  severity: string;
  description: string;
  resolved: boolean;
  detected_at: string;
  metadata: Record<string, unknown> | null;
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: "border-red-400 bg-red-50",
  HIGH:     "border-orange-400 bg-orange-50",
  WARNING:  "border-amber-400 bg-amber-50",
  INFO:     "border-blue-300 bg-blue-50",
};

const SEVERITY_BADGE: Record<string, string> = {
  CRITICAL: "bg-red-200 text-red-900",
  HIGH:     "bg-orange-200 text-orange-900",
  WARNING:  "bg-amber-200 text-amber-900",
  INFO:     "bg-blue-200 text-blue-900",
};

const TYPE_LABEL: Record<string, string> = {
  DOUBLE_VOTE_ATTEMPT:    "Double-vote attempt",
  RAPID_VOTE_PATTERN:     "Rapid vote pattern",
  STATION_OFFLINE:        "Station offline",
  BLOCKCHAIN_LAG:         "Blockchain lag",
  UNUSUAL_REJECTION_RATE: "Unusual rejection rate",
  SESSION_FLOOD:          "Session flood",
};

export default function AnomalyPage() {
  const { user } = useAuthStore();
  const stationId = user?.assigned_station_id;
  const qc = useQueryClient();

  const { data: anomalies = [], isLoading } = useQuery<AnomalyEvent[]>(
    ["all-anomalies"],
    () => api.get<AnomalyEvent[]>("/election/monitor/anomalies"),
    { refetchInterval: 15_000 }
  );

  const resolve = useMutation(
    (id: string) => api.patch(`/election/monitor/anomalies/${id}/resolve`, {}),
    { onSuccess: () => qc.invalidateQueries("all-anomalies") }
  );

  const runCheck = useMutation(
    () => api.post(`/election/monitor/station/${stationId}/check`, {}),
    { onSuccess: () => qc.invalidateQueries("all-anomalies") }
  );

  const critical  = anomalies.filter((a) => !a.resolved && a.severity === "CRITICAL");
  const high      = anomalies.filter((a) => !a.resolved && a.severity === "HIGH");
  const warnings  = anomalies.filter((a) => !a.resolved && !["CRITICAL","HIGH"].includes(a.severity));
  const resolved  = anomalies.filter((a) => a.resolved);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Anomaly monitor</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {critical.length + high.length + warnings.length} active alerts
          </p>
        </div>
        {stationId && (
          <button
            onClick={() => runCheck.mutate()}
            disabled={runCheck.isLoading}
            className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {runCheck.isLoading ? "Checking..." : "Run anomaly check"}
          </button>
        )}
      </div>

      {runCheck.isSuccess && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">
          Check complete. {(runCheck.data as any)?.anomalies_detected ?? 0} anomalies detected.
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-12 text-sm text-gray-400">Loading anomalies...</div>
      ) : anomalies.length === 0 ? (
        <div className="text-center py-12 bg-white border border-gray-200 rounded-xl">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <p className="text-sm font-medium text-gray-700">No anomalies detected</p>
          <p className="text-xs text-gray-400 mt-1">Station operating normally.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {[...critical, ...high, ...warnings, ...resolved].map((event) => (
            <div key={event.id}
              className={`border-l-4 rounded-xl p-5 ${
                event.resolved
                  ? "border-gray-300 bg-gray-50 opacity-60"
                  : SEVERITY_COLORS[event.severity] ?? "border-gray-300 bg-white"
              }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      event.resolved ? "bg-gray-200 text-gray-600" : (SEVERITY_BADGE[event.severity] ?? "bg-gray-200 text-gray-700")
                    }`}>
                      {event.resolved ? "RESOLVED" : event.severity}
                    </span>
                    <span className="text-sm font-medium text-gray-900">
                      {TYPE_LABEL[event.anomaly_type] ?? event.anomaly_type}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 mt-1">{event.description}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Detected {format(parseISO(event.detected_at), "dd MMM yyyy HH:mm:ss")}
                  </p>
                  {event.metadata && (
                    <details className="mt-2">
                      <summary className="text-xs text-gray-500 cursor-pointer">Technical details</summary>
                      <pre className="text-xs text-gray-600 mt-1 font-mono bg-white rounded p-2 overflow-auto">
                        {JSON.stringify(event.metadata, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
                {!event.resolved && (
                  <button
                    onClick={() => resolve.mutate(event.id)}
                    disabled={resolve.isLoading}
                    className="shrink-0 px-3 py-1.5 border border-gray-300 text-gray-600 text-xs rounded-lg hover:bg-white disabled:opacity-50"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
