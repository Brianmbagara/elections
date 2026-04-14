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
    e.preventDefault();
    setError("");
    try { await login(username, password); navigate("/", { replace: true }); }
    catch (err) { setError((err as Error).message || "Invalid credentials"); }
  };

  return (
    <div className="min-h-screen flex" style={{ background: "#f0f4f8" }}>
      {/* Left hero */}
      <div className="hidden lg:flex lg:w-5/12 flex-col justify-between p-10" style={{ background: "linear-gradient(160deg, #0f1729 0%, #1e2d5e 50%, #1d4ed8 100%)" }}>
        <div>
          <div className="flex items-center gap-3 mb-10">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center">
              <span className="text-white font-bold text-lg">IE</span>
            </div>
            <div>
              <p className="text-white font-bold text-lg" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>IEBC</p>
              <p className="text-white/60 text-xs">Independent Electoral and Boundaries Commission</p>
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white leading-tight mb-3" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Administration<br />Portal
          </h1>
          <p className="text-white/60 text-sm leading-relaxed mb-10">
            Secure access for IEBC officials, commissioners, and election managers.
          </p>
          <div className="space-y-3">
            {["AES-256 encrypted data at rest","Blockchain-immutable audit trail","Role-based access control","HMAC-signed audit logs"].map(f => (
              <div key={f} className="flex items-center gap-3 text-white/70 text-sm">
                <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"/></svg>
                </div>
                {f}
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="flex h-0.5 rounded-full overflow-hidden mb-4 w-20">
            <div className="flex-1" style={{ background: "#006600" }}/>
            <div className="flex-1" style={{ background: "#fff" }}/>
            <div className="flex-1" style={{ background: "#BB0000" }}/>
          </div>
          <p className="text-white/30 text-xs">Secure · Verifiable · Transparent</p>
        </div>
      </div>

      {/* Right login */}
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="lg:hidden text-center mb-8">
            <p className="font-bold text-xl text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>IEBC Election System</p>
            <p className="text-slate-500 text-sm mt-1">Administration Portal</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-8" style={{ boxShadow: "0 4px 24px 0 rgba(0,0,0,0.08)" }}>
            <div className="mb-6">
              <h2 className="font-bold text-xl text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Sign in</h2>
              <p className="text-slate-500 text-sm mt-1">IEBC officials only</p>
            </div>
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex gap-2 items-start">
                <svg className="w-4 h-4 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"/></svg>
                {error}
              </div>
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
                className="btn-primary w-full py-3 mt-2 justify-center">
                {isLoading ? (
                  <><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>Signing in...</>
                ) : "Sign in securely"}
              </button>
            </form>
            <div className="mt-5 pt-5 border-t border-slate-100">
              <p className="text-xs text-slate-400 text-center leading-relaxed">
                All access is logged. Unauthorised access is a criminal offence under the Elections Act.
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-400">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
            TLS 1.3 · JWT Authentication · Rate Limited
          </div>
        </div>
      </div>
    </div>
  );
}
