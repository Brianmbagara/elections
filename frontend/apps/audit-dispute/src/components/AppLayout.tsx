import { Outlet, NavLink } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

export default function AppLayout() {
  const { user, logout } = useAuthStore();
  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-60 bg-white border-r border-gray-200 flex flex-col">
        <div className="px-4 py-5 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">Election System</p>
          <p className="text-xs text-gray-500 mt-0.5">Audit & Dispute Portal</p>
          <span className="inline-block mt-2 px-2 py-0.5 bg-purple-100 text-purple-700 text-xs rounded-full">
            Phase 9 — Audit
          </span>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {[
            { to: "/overview",   label: "Audit overview" },
            { to: "/blockchain", label: "Blockchain query" },
            { to: "/tallies",    label: "Tally audit" },
            { to: "/disputes",   label: "Dispute log" },
          ].map((item) => (
            <NavLink key={item.to} to={item.to}
              className={({ isActive }) =>
                `block px-3 py-2 rounded-lg text-sm ${isActive
                  ? "bg-purple-50 text-purple-700 font-medium"
                  : "text-gray-600 hover:bg-gray-50"
                }`
              }>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-700 px-3">{user?.username}</p>
          <p className="text-xs text-gray-400 px-3 mb-2">{user?.role}</p>
          <button onClick={logout}
            className="w-full px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg text-left">
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto p-8"><Outlet /></main>
    </div>
  );
}
