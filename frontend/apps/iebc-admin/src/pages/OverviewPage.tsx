import { useQuery } from "react-query";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { api } from "../../../../shared/utils/apiClient";
import type { RegistrationStats } from "../../../../shared/types";

const PIE_COLORS = ["#1d4ed8", "#d97706", "#dc2626"];

export default function OverviewPage() {
  const { data: stats, isLoading } = useQuery<RegistrationStats>(
    "admin-stats",
    () => api.get<RegistrationStats>("/admin/stats"),
    { refetchInterval: 30_000 }
  );
  const { data: phase } = useQuery(
    "phase",
    () => api.get<{ current_phase: string; updated_at: string }>("/admin/phase"),
    { refetchInterval: 15_000 }
  );

  if (isLoading) return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 w-48 bg-slate-200 rounded-xl"/>
      <div className="grid grid-cols-4 gap-4">{[...Array(4)].map((_,i) => <div key={i} className="h-24 bg-slate-100 rounded-2xl"/>)}</div>
    </div>
  );
  if (!stats) return <div className="text-sm text-slate-400">Failed to load statistics</div>;

  const pieData = [
    { name: "Verified", value: stats.verified },
    { name: "Pending", value: stats.pending },
    { name: "Rejected", value: stats.rejected },
  ];

  const coveragePct = stats.total_registered > 0
    ? Math.round((stats.tokens_issued / stats.total_registered) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Registration overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live voter registration statistics
          </p>
        </div>
        {phase && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"/>
            Phase: <span className="font-semibold text-slate-700">{phase.current_phase}</span>
          </div>
        )}
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total registered", value: stats.total_registered.toLocaleString(), bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
          { label: "Verified voters",  value: stats.verified.toLocaleString(),          bg: "#f0fdf4", text: "#15803d", border: "#86efac" },
          { label: "Pending review",   value: stats.pending.toLocaleString(),           bg: "#fffbeb", text: "#d97706", border: "#fde68a" },
          { label: "Tokens issued",    value: stats.tokens_issued.toLocaleString(),     bg: "#f5f3ff", text: "#7c3aed", border: "#c4b5fd" },
        ].map(card => (
          <div key={card.label} className="rounded-2xl border p-5"
            style={{ background: card.bg, borderColor: card.border }}>
            <p className="text-2xl font-bold" style={{ color: card.text, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              {card.value}
            </p>
            <p className="text-xs font-medium mt-1" style={{ color: card.text, opacity: 0.7 }}>{card.label}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4">Registration status</h2>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]}/>)}
              </Pie>
              <Tooltip formatter={(v: number) => v.toLocaleString()}/>
            </PieChart>
          </ResponsiveContainer>
          <div className="flex justify-center gap-4 mt-2">
            {pieData.map((d, i) => (
              <div key={d.name} className="flex items-center gap-1.5 text-xs text-slate-600">
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: PIE_COLORS[i] }}/>
                {d.name}: {d.value.toLocaleString()}
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4">Registrations by region</h2>
          {stats.by_region.length === 0 ? (
            <div className="flex items-center justify-center h-48 text-sm text-slate-400">No regional data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.by_region} margin={{ left: -10 }}>
                <XAxis dataKey="region_name" tick={{ fontSize: 11 }}/>
                <YAxis tick={{ fontSize: 11 }}/>
                <Tooltip/>
                <Bar dataKey="count" fill="#1d4ed8" radius={[6,6,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Blockchain token coverage */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-700">Blockchain token coverage</h2>
          <span className="text-sm font-bold" style={{ color: "#15803d" }}>{coveragePct}%</span>
        </div>
        <div className="bg-slate-100 rounded-full h-3 overflow-hidden">
          <div className="h-3 rounded-full transition-all duration-700"
            style={{ width: `${coveragePct}%`, background: "linear-gradient(90deg, #15803d, #22c55e)" }}/>
        </div>
        <p className="text-xs text-slate-400 mt-2">
          {stats.tokens_issued.toLocaleString()} of {stats.total_registered.toLocaleString()} voters have a Fabric ledger token
        </p>
      </div>
    </div>
  );
}
