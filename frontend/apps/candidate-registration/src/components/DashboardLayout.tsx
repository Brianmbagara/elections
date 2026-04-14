import { Outlet, NavLink } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

const ROLE_BADGE: Record<string, string> = {
  CANDIDATE_REGISTRATION_OFFICER: "bg-teal-100 text-teal-800",
  COUNTY_ELECTION_MANAGER:        "bg-amber-100 text-amber-800",
  REGIONAL_COORDINATOR:           "bg-blue-100 text-blue-800",
  COMMISSIONER:                   "bg-purple-100 text-purple-800",
  CHAIRPERSON:                     "bg-red-100 text-red-800",
  OBSERVER:                        "bg-gray-100 text-gray-600",
};

const CAN_APPROVE = [
  "REGIONAL_COORDINATOR","COMMISSIONER","CHAIRPERSON",
];

export default function DashboardLayout() {
  const { user, logout } = useAuthStore();
  const role = user?.role ?? "";
  const isObserver = role === "OBSERVER";

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-60 bg-white border-r border-gray-200 flex flex-col">
        <div className="px-4 py-5 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">Election System</p>
          <p className="text-xs text-gray-500 mt-0.5">Candidate Registration</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {!isObserver && (
            <NavLink to="/register"
              className={({ isActive }) =>
                `block px-3 py-2 rounded-lg text-sm ${isActive ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-600 hover:bg-gray-50"}`
              }>
              Register candidate
            </NavLink>
          )}
          <NavLink to="/candidates"
            className={({ isActive }) =>
              `block px-3 py-2 rounded-lg text-sm ${isActive ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-600 hover:bg-gray-50"}`
            }>
            All candidates
          </NavLink>
          {CAN_APPROVE.includes(role) && (
            <NavLink to="/approvals"
              className={({ isActive }) =>
                `block px-3 py-2 rounded-lg text-sm ${isActive ? "bg-teal-50 text-teal-700 font-medium" : "text-gray-600 hover:bg-gray-50"}`
              }>
              Pending approvals
            </NavLink>
          )}
        </nav>

        <div className="p-3 border-t border-gray-100 space-y-2">
          <div className="px-3">
            <p className="text-xs font-medium text-gray-700">{user?.username}</p>
            <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium ${ROLE_BADGE[role] ?? "bg-gray-100 text-gray-700"}`}>
              {role.replace(/_/g, " ")}
            </span>
          </div>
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
