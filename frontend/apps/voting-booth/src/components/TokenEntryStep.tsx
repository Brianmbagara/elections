import { useState, useRef, useEffect } from "react";
import { useBoothStore } from "../store/boothStore";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

export default function TokenEntryStep() {
  const [tokenInput, setTokenInput] = useState("");
  const [officerToken, setOfficerToken] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { setStep, setSession, setBallot } = useBoothStore();

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim() || !officerToken.trim()) return;
    setError("");
    setIsSubmitting(true);
    setStep("LOADING");
    try {
      const sessionRes = await fetch(`${API_BASE}/voting/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${officerToken.trim()}` },
        body: JSON.stringify({ blockchain_token_id: tokenInput.trim().toUpperCase() }),
      });
      if (!sessionRes.ok) {
        const err = await sessionRes.json().catch(() => ({ detail: "Verification failed" }));
        throw new Error(err.detail ?? "Session creation failed");
      }
      const session = await sessionRes.json();
      setSession(session.id, session.expires_at);
      const ballotRes = await fetch(`${API_BASE}/voting/ballot/${session.id}`);
      if (!ballotRes.ok) throw new Error("Failed to load ballot. Please contact an officer.");
      setBallot(await ballotRes.json());
      setStep("BALLOT");
    } catch (err) {
      setError((err as Error).message);
      setStep("TOKEN_ENTRY");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6" style={{ background: "var(--booth-bg)" }}>
      <div className="w-full max-w-md">

        {/* IEBC Header */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-20 h-20 rounded-2xl flex items-center justify-center" style={{ background: "#1e2d5e" }}>
              <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
                <path d="M22 2L4 10v14c0 10 8 17 18 20 10-3 18-10 18-20V10L22 2z" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5"/>
                <clipPath id="bc"><path d="M22 4L6 11.5v12.5c0 9 7.5 15.5 16 18.5 8.5-3 16-9.5 16-18.5V11.5L22 4z"/></clipPath>
                <g clipPath="url(#bc)">
                  <rect x="6" y="4"  width="32" height="11" fill="#006600"/>
                  <rect x="6" y="15" width="32" height="5"  fill="#000"/>
                  <rect x="6" y="20" width="32" height="5"  fill="#BB0000"/>
                  <rect x="6" y="25" width="32" height="5"  fill="#000"/>
                  <rect x="6" y="30" width="32" height="11" fill="#006600"/>
                  <ellipse cx="22" cy="22" rx="5" ry="8" fill="white" opacity="0.9"/>
                  <rect x="21" y="14" width="2" height="16" fill="#BB0000"/>
                </g>
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-bold text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Welcome to Your Voting Booth
          </h1>
          <p className="text-slate-500 text-sm mt-2 leading-relaxed">
            Independent Electoral and Boundaries Commission
          </p>
          {/* Kenya stripe */}
          <div className="flex h-1 rounded-full overflow-hidden w-24 mx-auto mt-3">
            <div className="flex-1" style={{ background: "#006600" }}/>
            <div className="flex-1" style={{ background: "#000" }}/>
            <div className="flex-1" style={{ background: "#BB0000" }}/>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-800 flex gap-3">
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"/>
            </svg>
            {error}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5" style={{ boxShadow: "0 4px 24px 0 rgba(0,0,0,0.08)" }}>
          <div>
            <label className="block text-base font-semibold text-slate-800 mb-2">
              Your voter token
            </label>
            <input ref={inputRef} value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
              placeholder="TOKEN-XXXXXXXXXXXXXXXX"
              className="w-full px-4 py-3.5 text-base font-mono border-2 border-slate-200 rounded-xl
                focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100
                bg-slate-50 uppercase tracking-wider"
              autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false}
            />
          </div>
          <div>
            <label className="block text-base font-semibold text-slate-800 mb-2">
              Officer authentication
            </label>
            <input value={officerToken} onChange={(e) => setOfficerToken(e.target.value)}
              type="password" placeholder="Officer JWT token"
              className="w-full px-4 py-3.5 text-base border-2 border-slate-200 rounded-xl
                focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
              autoComplete="off"
            />
          </div>
          <button type="button" onClick={handleSubmit}
            disabled={isSubmitting || !tokenInput.trim() || !officerToken.trim()}
            className="booth-btn-primary">
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Verifying...
              </span>
            ) : "Begin voting session"}
          </button>
        </div>

        <p className="text-center text-xs text-slate-400 mt-5 leading-relaxed">
          Your vote is secret. No one can link your choices to your identity.
          <br />Need help? Press the call button or ask your presiding officer.
        </p>
      </div>
    </div>
  );
}
