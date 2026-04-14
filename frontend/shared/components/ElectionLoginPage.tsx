/**
 * LoginPage.tsx — Election System branded login
 * Used by: registration-officer, iebc-admin, presiding-officer, audit-dispute
 *
 * Replace the existing LoginPage.tsx in each app with this template,
 * adjusting portalName, portalDesc, and accentColor per app.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";

interface LoginPageProps {
  portalName: string;
  portalDesc: string;
  useAuthStore: () => { login: (u: string, p: string) => Promise<void>; isLoading: boolean };
  accentClass?: string;     // Tailwind bg class for the hero panel
  showMFA?: boolean;
}

export default function ElectionLoginPage({
  portalName,
  portalDesc,
  useAuthStore,
  accentClass = "bg-primary-800",
  showMFA = false,
}: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode]   = useState("");
  const [error, setError]       = useState("");
  const { login, isLoading }    = useAuthStore();
  const navigate                = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await login(username, password);
      navigate("/", { replace: true });
    } catch (err) {
      setError((err as Error).message || "Invalid credentials");
    }
  };

  return (
    <div className="min-h-screen flex" style={{ background: "#f0f4f8" }}>

      {/* Left hero panel */}
      <div className={`hidden lg:flex lg:w-5/12 flex-col justify-between p-10 ${accentClass} text-white`}>
        {/* IEBC Branding */}
        <div>
          <div className="flex items-center gap-3 mb-12">
            <svg width="48" height="48" viewBox="0 0 44 44" fill="none">
              <path d="M22 2L4 10v14c0 10 8 17 18 20 10-3 18-10 18-20V10L22 2z"
                fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />
              <clipPath id="lc"><path d="M22 4L6 11.5v12.5c0 9 7.5 15.5 16 18.5 8.5-3 16-9.5 16-18.5V11.5L22 4z"/></clipPath>
              <g clipPath="url(#lc)">
                <rect x="6" y="4"  width="32" height="11" fill="#006600" />
                <rect x="6" y="15" width="32" height="5"  fill="#000" />
                <rect x="6" y="20" width="32" height="5"  fill="#BB0000" />
                <rect x="6" y="25" width="32" height="5"  fill="#000" />
                <rect x="6" y="30" width="32" height="11" fill="#006600" />
                <ellipse cx="22" cy="22" rx="5" ry="8" fill="white" opacity="0.9" />
                <rect x="21" y="14" width="2" height="16" fill="#BB0000" />
              </g>
            </svg>
            <div>
              <p className="font-display font-bold text-xl leading-tight">IEBC</p>
              <p className="text-white/70 text-xs">Independent Electoral and Boundaries Commission</p>
            </div>
          </div>

          <h1 className="font-display text-3xl font-bold leading-snug mb-4">
            {portalName}
          </h1>
          <p className="text-white/70 text-sm leading-relaxed mb-10">
            {portalDesc}
          </p>

          {/* Security features */}
          <div className="space-y-3">
            {[
              { icon: "🔒", text: "End-to-end AES-256 encryption" },
              { icon: "⛓️", text: "Hyperledger Fabric blockchain integrity" },
              { icon: "🛡️", text: "Role-based access control" },
              { icon: "📋", text: "Immutable HMAC-signed audit log" },
            ].map((f) => (
              <div key={f.text} className="flex items-center gap-3 text-sm text-white/80">
                <span className="text-base" style={{ fontSize: 16 }}>{f.icon}</span>
                {f.text}
              </div>
            ))}
          </div>
        </div>

        {/* Kenya flag stripe at bottom */}
        <div>
          <div className="w-full h-0.5 flex mb-4 rounded-full overflow-hidden">
            <div className="flex-1" style={{ background: "#006600" }} />
            <div className="flex-1" style={{ background: "#fff" }} />
            <div className="flex-1" style={{ background: "#BB0000" }} />
          </div>
          <p className="text-white/40 text-xs">
            Secure • Verifiable • Transparent
          </p>
        </div>
      </div>

      {/* Right login panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="w-full max-w-sm">

          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <p className="font-display font-bold text-xl text-slate-900">IEBC Election System</p>
            <p className="text-slate-500 text-sm mt-1">{portalName}</p>
          </div>

          {/* Card */}
          <div className="card p-8">
            <div className="mb-6">
              <h2 className="font-display text-xl font-bold text-slate-900">Sign in</h2>
              <p className="text-slate-500 text-sm mt-1">{portalDesc}</p>
            </div>

            {error && (
              <div className="alert-critical mb-4 animate-fade-in text-sm">
                <svg className="w-4 h-4 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" />
                </svg>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Username
                </label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input"
                  autoComplete="username"
                  placeholder="Enter your username"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                />
              </div>

              {showMFA && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Authenticator code
                  </label>
                  <input
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="input font-mono text-center text-lg tracking-widest"
                    placeholder="000000"
                    inputMode="numeric"
                    maxLength={6}
                  />
                  <p className="text-xs text-slate-400 mt-1">
                    Required for your role. Open your authenticator app.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="btn-primary w-full py-3 mt-2"
              >
                {isLoading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Authenticating...
                  </>
                ) : "Sign in securely"}
              </button>
            </form>

            {/* Security notice */}
            <div className="mt-6 pt-5 border-t border-slate-100">
              <p className="text-xs text-slate-400 text-center leading-relaxed">
                All access is logged and monitored. Unauthorised access is a criminal offence
                under the Elections Act.
              </p>
            </div>
          </div>

          {/* Session security note */}
          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-400">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Secured with TLS 1.3 + JWT authentication
          </div>
        </div>
      </div>
    </div>
  );
}
