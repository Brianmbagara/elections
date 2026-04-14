import { Outlet, NavLink } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { useQuery } from "react-query";
import { api } from "../../../../shared/utils/apiClient";

const ALL_NAV = [
  { to: "/overview", label: "Overview",            icon: "chart",  roles: ["CHAIRPERSON","COMMISSIONER","REGIONAL_COORDINATOR","COUNTY_ELECTION_MANAGER"] },
  { to: "/users",    label: "System users",         icon: "users",  roles: ["CHAIRPERSON","COMMISSIONER"] },
  { to: "/phase",    label: "Phase control",        icon: "phase",  roles: ["CHAIRPERSON","COMMISSIONER"] },
  { to: "/regions",  label: "Regions & stations",   icon: "map",    roles: ["CHAIRPERSON","COMMISSIONER","REGIONAL_COORDINATOR","COUNTY_ELECTION_MANAGER"] },
];

const ROLE_STYLE: Record<string, string> = {
  CHAIRPERSON: "bg-purple-100 text-purple-800",
  COMMISSIONER: "bg-blue-100 text-blue-800",
  REGIONAL_COORDINATOR: "bg-teal-100 text-teal-800",
  COUNTY_ELECTION_MANAGER: "bg-amber-100 text-amber-800",
};

const ICON_SVG: Record<string, React.ReactNode> = {
  chart: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>,
  users: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"/></svg>,
  phase: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>,
  map:   <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>,
};

const PHASE_STYLE: Record<string, string> = {
  SETUP: "bg-slate-100 text-slate-700", REGISTRATION: "bg-blue-100 text-blue-800",
  AUTHENTICATION: "bg-indigo-100 text-indigo-800", VOTING: "bg-green-100 text-green-800",
  COUNTING: "bg-amber-100 text-amber-800", RESULTS: "bg-emerald-100 text-emerald-800",
  AUDIT: "bg-purple-100 text-purple-800",
};

export default function DashboardLayout() {
  const { user, logout } = useAuthStore();
  const role = user?.role ?? "";
  const visible = ALL_NAV.filter(n => n.roles.includes(role));

  const { data: phaseData } = useQuery("phase-layout",
    () => api.get<{ current_phase: string }>("/admin/phase"),
    { refetchInterval: 30_000 }
  );

  return (
    <div className="flex h-screen" style={{ background: "#f0f4f8" }}>
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col">
        {/* Kenya stripe */}
        <div className="h-1 flex">
          <div className="flex-1 bg-[#006600]"/><div className="flex-1 bg-black"/><div className="flex-1 bg-[#BB0000]"/>
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1e2d5e] flex items-center justify-center text-white font-bold text-sm">IE</div>
            <div>
              <p className="font-semibold text-sm text-slate-900">IEBC Admin</p>
              <p className="text-xs text-slate-400">Election System</p>
            </div>
          </div>
          {phaseData && (
            <span className={`mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider rounded-full ${PHASE_STYLE[phaseData.current_phase] ?? "bg-slate-100 text-slate-700"}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse opacity-70" />
              {phaseData.current_phase}
            </span>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 p-3 space-y-0.5">
          {visible.map(item => (
            <NavLink key={item.to} to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  isActive
                    ? "bg-[#eff6ff] text-[#1d4ed8] font-medium"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`
              }>
              {ICON_SVG[item.icon]}
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* User footer */}
        <div className="p-3 border-t border-slate-100">
          <div className="flex items-center gap-3 px-2 py-1 mb-1">
            <div className="w-8 h-8 rounded-full bg-[#dbeafe] flex items-center justify-center text-[#1d4ed8] font-semibold text-sm shrink-0">
              {user?.username?.[0]?.toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 truncate">{user?.username}</p>
              <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${ROLE_STYLE[role] ?? "bg-slate-100 text-slate-600"}`}>
                {role.replace(/_/g, " ")}
              </span>
            </div>
          </div>
          <button onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-700 rounded-xl transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <div className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between">
          <div />
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            Live system
          </div>
        </div>
        <div className="p-8"><Outlet /></div>
      </main>
    </div>
  );
}
