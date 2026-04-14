import { useBoothStore } from "../store/boothStore";

export default function ErrorStep() {
  const { error, reset } = useBoothStore();
  const isExpired = error?.toLowerCase().includes("expir");

  return (
    <div className="flex-1 flex items-center justify-center p-6" style={{ background: "var(--booth-bg)" }}>
      <div className="w-full max-w-md text-center">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
          style={{ background: "#fee2e2" }}>
          {isExpired ? (
            <svg className="w-10 h-10 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          ) : (
            <svg className="w-10 h-10 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
          )}
        </div>

        <h1 className="text-xl font-bold text-slate-900 mb-2" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
          {isExpired ? "Session Expired" : "Something Went Wrong"}
        </h1>

        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl mb-5 text-left">
          <p className="text-sm text-red-800 leading-relaxed">{error}</p>
        </div>

        {isExpired ? (
          <>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              Your voting session timed out for security. Your blockchain token remains valid and unused.
              Please ask a verification officer to re-authenticate you.
            </p>
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800 mb-5">
              <p className="font-semibold mb-1">Your vote was NOT cast</p>
              <p className="text-xs">No vote was recorded. You can try again with a new session.</p>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            Your blockchain token has not been consumed — you can try again.
            Please ask your presiding officer for assistance.
          </p>
        )}

        <button onClick={reset} className="booth-btn-primary">
          Start over
        </button>
        <p className="text-xs text-slate-400 mt-4">
          Or press the call button on the booth panel to summon an officer.
        </p>
      </div>
    </div>
  );
}
