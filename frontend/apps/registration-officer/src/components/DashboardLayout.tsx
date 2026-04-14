import { Outlet, NavLink } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

const navItems = [
  { to: "/register", label: "Register voter" },
  { to: "/lookup", label: "Voter lookup" },
];

export default function DashboardLayout() {
  const { user, logout } = useAuthStore();

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-56 bg-white border-r border-gray-200 flex flex-col">
        <div className="px-4 py-5 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">Election System</p>
          <p className="text-xs text-gray-500 mt-0.5">Registration Officer</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `block px-3 py-2 rounded-lg text-sm ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700 font-medium"
                    : "text-gray-600 hover:bg-gray-50"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-gray-100">
          <p className="text-xs text-gray-500 px-3 mb-1">{user?.username}</p>
          <p className="text-xs text-gray-400 px-3 mb-2">{user?.role}</p>
          <button
            onClick={logout}
            className="w-full px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg text-left"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
