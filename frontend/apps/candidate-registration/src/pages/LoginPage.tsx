import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { login, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    try { await login(username, password); navigate("/", { replace: true }); }
    catch (err) { setError((err as Error).message || "Invalid credentials"); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "#f0f4f8" }}>
      <div className="w-full max-w-sm">
        {/* IEBC Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-4" style={{ background: "#1e2d5e" }}>
            <span className="text-white font-bold text-lg">IE</span>
          </div>
          <div className="flex justify-center h-1 mb-3">
            <div className="flex w-20 rounded-full overflow-hidden">
              <div className="flex-1" style={{ background: "#006600" }}/>
              <div className="flex-1" style={{ background: "#000" }}/>
              <div className="flex-1" style={{ background: "#BB0000" }}/>
            </div>
          </div>
          <h1 className="font-bold text-xl text-slate-900">Candidate Registration</h1>
          <p className="text-slate-500 text-sm mt-1">Candidate registration officers and IEBC staff</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-8" style={{ boxShadow: "0 4px 24px 0 rgba(0,0,0,0.08)" }}>
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Username</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)}
                className="input" autoComplete="username" placeholder="Your username" required/>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                className="input" autoComplete="current-password" placeholder="••••••••" required/>
            </div>
            <button type="submit" disabled={isLoading}
              className="btn-primary w-full py-3 justify-center">
              {isLoading ? "Signing in..." : "Sign in securely"}
            </button>
          </form>
          <p className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-400 text-center leading-relaxed">
            All access is monitored and logged to the audit trail.
          </p>
        </div>
      </div>
    </div>
  );
}
