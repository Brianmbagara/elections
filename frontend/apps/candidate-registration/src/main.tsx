import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "react-query";

import LoginPage from "./pages/LoginPage";
import DashboardLayout from "./components/DashboardLayout";
import RegisterCandidatePage from "./pages/RegisterCandidatePage";
import CandidateListPage from "./pages/CandidateListPage";
import ApprovalsPage from "./pages/ApprovalsPage";
import CandidateDetailPage from "./pages/CandidateDetailPage";
import { useAuthStore } from "./store/authStore";

import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

const ALLOWED_ROLES = [
  "CANDIDATE_REGISTRATION_OFFICER",
  "COUNTY_ELECTION_MANAGER",
  "REGIONAL_COORDINATOR",
  "COMMISSIONER",
  "CHAIRPERSON",
  "OBSERVER",
];

function RequireAuth({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!ALLOWED_ROLES.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="font-medium text-gray-800">Access denied</p>
          <p className="text-sm text-gray-500 mt-1">Role {user.role} cannot access this portal.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={<RequireAuth><DashboardLayout /></RequireAuth>}
          >
            <Route index element={<Navigate to="/register" replace />} />
            <Route path="register" element={<RegisterCandidatePage />} />
            <Route path="candidates" element={<CandidateListPage />} />
            <Route path="candidates/:id" element={<CandidateDetailPage />} />
            <Route path="approvals" element={<ApprovalsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
