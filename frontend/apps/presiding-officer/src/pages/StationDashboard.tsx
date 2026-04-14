import { useQuery } from "react-query";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";
import { api } from "../../../../shared/utils/apiClient";
import { useAuthStore } from "../store/authStore";
import { useState } from "react";

interface StationHealth {
  polling_station_id: string;
  votes_last_hour: number;
  active_sessions: number;
  open_anomalies: number;
  critical_anomalies: number;
  health_status: "HEALTHY" | "WARNING" | "CRITICAL";
  checked_at: string;
}

interface StationStats {
  active_sessions: number;
  completed_sessions: number;
  total_votes_cast: number;
}

const HEALTH_COLORS = {
  HEALTHY:  "bg-green-100 text-green-800 border-green-300",
  WARNING:  "bg-amber-100 text-amber-800 border-amber-300",
  CRITICAL: "bg-red-100 text-red-800 border-red-300",
};

export default function StationDashboard() {
  const { user } = useAuthStore();
  const stationId = user?.assigned_station_id;
  const [showAll, setShowAll] = useState(false);

  const { data: health, isLoading: healthLoading } = useQuery<StationHealth>(
    ["station-health", stationId],
    () => api.get<StationHealth>(`/election/monitor/station/${stationId}/health`),
    { enabled: !!stationId, refetchInterval: 15_000 }
  );

  const { data: stats } = useQuery<StationStats>(
    ["station-stats", stationId],
    () => api.get<StationStats>(`/voting/sessions/station/${stationId}/stats`),
    { enabled: !!stationId, refetchInterval: 15_000 }
  );

  const { data: anomalies = [] } = useQuery(
    ["anomalies-station", stationId],
    () => api.get<any[]>(`/election/monitor/anomalies?station_id=${stationId}`),
    { enabled: !!stationId, refetchInterval: 20_000 }
  );

  if (!stationId) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <p className="text-gray-500 font-medium">No station assigned</p>
          <p className="text-sm text-gray-400 mt-1">
            Contact your County Election Manager to assign you to a polling station.
          </p>
        </div>
      </div>
    );
  }

  const turnout = stats && health
    ? null  // Would need total registered voters to compute
    : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-medium text-gray-900">Station dashboard</h1>
        {health && (
          <span className={`px-3 py-1 rounded-full text-sm font-medium border ${
            HEALTH_COLORS[health.health_status]
          }`}>
            {health.health_status}
          </span>
        )}
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-4 gap-4">
        <KPICard
          label="Total votes cast"
          value={stats?.total_votes_cast?.toLocaleString() ?? "—"}
          color="indigo"
        />
        <KPICard
          label="Active sessions"
          value={stats?.active_sessions?.toString() ?? "—"}
          color="teal"
        />
        <KPICard
          label="Votes last hour"
          value={health?.votes_last_hour?.toString() ?? "—"}
          color="blue"
        />
        <KPICard
          label="Open anomalies"
          value={health?.open_anomalies?.toString() ?? "—"}
          color={health?.open_anomalies ? "red" : "green"}
        />
      </div>

      {/* Anomaly alert banner */}
      {health?.critical_anomalies ? (
        <div className="p-4 bg-red-50 border border-red-300 rounded-xl flex items-center gap-3">
          <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse shrink-0" />
          <p className="text-sm font-medium text-red-800">
            {health.critical_anomalies} critical anomal{health.critical_anomalies === 1 ? "y" : "ies"} detected.
            Immediate attention required.
          </p>
          <a href="/anomalies" className="ml-auto text-sm text-red-700 underline shrink-0">
            View anomalies →
          </a>
        </div>
      ) : health?.open_anomalies ? (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-3">
          <div className="w-3 h-3 bg-amber-500 rounded-full animate-pulse shrink-0" />
          <p className="text-sm text-amber-800">
            {health.open_anomalies} warning{health.open_anomalies !== 1 ? "s" : ""} active.
          </p>
          <a href="/anomalies" className="ml-auto text-sm text-amber-700 underline shrink-0">
            Review →
          </a>
        </div>
      ) : health ? (
        <div className="p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2">
          <div className="w-3 h-3 bg-green-500 rounded-full shrink-0" />
          <p className="text-sm text-green-800">All systems nominal. No active anomalies.</p>
        </div>
      ) : null}

      {/* Station info */}
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Station details</h2>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-gray-500">Station ID</dt>
            <dd className="font-mono text-gray-700 text-xs mt-0.5">{stationId}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Officer</dt>
            <dd className="text-gray-700 mt-0.5">{user?.username} ({user?.role})</dd>
          </div>
          {health && (
            <div>
              <dt className="text-gray-500">Last health check</dt>
              <dd className="text-gray-700 mt-0.5">
                {new Date(health.checked_at).toLocaleTimeString()}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}

function KPICard({ label, value, color }: { label: string; value: string; color: string }) {
  const colors: Record<string, string> = {
    indigo: "bg-indigo-50 text-indigo-700",
    teal:   "bg-teal-50 text-teal-700",
    blue:   "bg-blue-50 text-blue-700",
    green:  "bg-green-50 text-green-700",
    red:    "bg-red-50 text-red-700",
  };
  return (
    <div className={`rounded-xl p-5 ${colors[color] ?? colors.indigo}`}>
      <p className="text-2xl font-medium">{value}</p>
      <p className="text-xs mt-1 opacity-75">{label}</p>
    </div>
  );
}
