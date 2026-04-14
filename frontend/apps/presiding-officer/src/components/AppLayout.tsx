import { Outlet, NavLink } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

const COUNTING_ROLES = ["RETURNING_OFFICER","COUNTY_ELECTION_MANAGER","REGIONAL_COORDINATOR","COMMISSIONER","CHAIRPERSON"];
const RESULTS_ROLES  = [...COUNTING_ROLES, "OBSERVER"];

export default function AppLayout() {
  const { user, logout } = useAuthStore();
  const role = user?.role ?? "";

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-60 bg-white border-r border-gray-200 flex flex-col">
        <div className="px-4 py-5 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">Election System</p>
          <p className="text-xs text-gray-500 mt-0.5">Presiding Officer Portal</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {[
            { to: "/dashboard",  label: "Station dashboard",  roles: ALLOWED_ALL },
            { to: "/anomalies",  label: "Anomaly monitor",    roles: ALLOWED_ALL },
            { to: "/tally",      label: "Vote counting",      roles: COUNTING_ROLES },
            { to: "/results",    label: "Results",            roles: RESULTS_ROLES },
          ].filter((n) => n.roles.includes(role)).map((item) => (
            <NavLink key={item.to} to={item.to}
              className={({ isActive }) =>
                `block px-3 py-2 rounded-lg text-sm ${isActive
                  ? "bg-indigo-50 text-indigo-700 font-medium"
                  : "text-gray-600 hover:bg-gray-50"
                }`
              }>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-700 px-3">{user?.username}</p>
          <p className="text-xs text-gray-400 px-3 mb-2">{role.replace(/_/g, " ")}</p>
          <button onClick={logout}
            className="w-full px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg text-left">
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}

const ALLOWED_ALL = [
  "PRESIDING_OFFICER","DEPUTY_PRESIDING_OFFICER","RETURNING_OFFICER",
  "COUNTY_ELECTION_MANAGER","REGIONAL_COORDINATOR","ICT_OFFICER",
  "COMMISSIONER","CHAIRPERSON","OBSERVER",
];
