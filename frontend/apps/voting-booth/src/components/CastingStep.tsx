import { useEffect, useState } from "react";
import { useBoothStore } from "../store/boothStore";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";
const POSITION_LABELS: Record<string, string> = {
  PRESIDENT: "President", GOVERNOR: "Governor", SENATOR: "Senator",
  WOMEN_REP: "Women Representative", MP: "Member of Parliament", MCA: "Member of County Assembly",
};

export default function CastingStep() {
  const { sessionId, selections, setReceipt, setError } = useBoothStore();
  const [progress, setProgress] = useState<"submitting" | "blockchain" | "done">("submitting");
  const [txCount, setTxCount] = useState(0);
  const total = Object.keys(selections).length;

  useEffect(() => {
    if (!sessionId) { setError("Session ID missing. Please restart."); return; }
    const submit = async () => {
      try {
        const payload: Record<string, string> = {};
        for (const [pos, c] of Object.entries(selections)) payload[pos] = c.id;
        setProgress("blockchain");
        const res = await fetch(`${API_BASE}/voting/cast`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sessionId, selections: payload }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: "Vote submission failed" }));
          throw new Error(err.detail ?? "Failed to cast vote");
        }
        const receipt = await res.json();
        const txIds = Object.keys(receipt.blockchain_tx_ids ?? {});
        for (let i = 1; i <= txIds.length; i++) {
          await new Promise(r => setTimeout(r, 400));
          setTxCount(i);
        }
        setProgress("done");
        await new Promise(r => setTimeout(r, 700));
        setReceipt(receipt);
      } catch (err) { setError((err as Error).message); }
    };
    submit();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex items-center justify-center p-6" style={{ background: "var(--booth-bg)" }}>
      <div className="w-full max-w-md text-center">
        {/* Animated icon */}
        <div className="relative w-20 h-20 mx-auto mb-6">
          {progress !== "done" ? (
            <>
              <div className="absolute inset-0 rounded-full border-4 border-slate-200"/>
              <div className="absolute inset-0 rounded-full border-4 border-t-transparent animate-spin"
                style={{ borderColor: "transparent", borderTopColor: "#1d4ed8" }}/>
              <div className="absolute inset-2 rounded-full flex items-center justify-center"
                style={{ background: "#eff6ff" }}>
                <svg className="w-7 h-7 text-[#1d4ed8]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                </svg>
              </div>
            </>
          ) : (
            <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ background: "#dcfce7" }}>
              <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="#15803d" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
              </svg>
            </div>
          )}
        </div>

        <h1 className="text-xl font-bold text-slate-900 mb-2" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
          {progress === "submitting" && "Encrypting your vote..."}
          {progress === "blockchain" && "Writing to blockchain..."}
          {progress === "done" && "Vote recorded!"}
        </h1>
        <p className="text-sm text-slate-500 mb-8">
          {progress === "blockchain" && "Your vote is being written to the Hyperledger Fabric ledger."}
          {progress === "done" && "Your vote has been permanently and anonymously recorded."}
        </p>

        {progress === "blockchain" && total > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              Recording transactions
            </p>
            <div className="space-y-3">
              {Object.keys(selections).map((pos, idx) => {
                const done = idx < txCount;
                const active = idx === txCount;
                return (
                  <div key={pos} className="flex items-center gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      done ? "bg-green-100" : active ? "bg-blue-100" : "bg-slate-100"
                    }`}>
                      {done ? (
                        <svg className="w-3.5 h-3.5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                        </svg>
                      ) : (
                        <div className={`w-2 h-2 rounded-full ${active ? "bg-blue-500 animate-pulse" : "bg-slate-300"}`}/>
                      )}
                    </div>
                    <p className={`text-sm font-medium ${done ? "text-green-700" : active ? "text-blue-700" : "text-slate-400"}`}>
                      {POSITION_LABELS[pos] ?? pos}
                    </p>
                    {done && <span className="ml-auto text-xs text-slate-400 font-mono">TX written</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-xs text-slate-400 mt-6">
          Do not close this window or leave the booth until the process completes.
        </p>
      </div>
    </div>
  );
}
