import { useBoothStore } from "../store/boothStore";
import { useSessionTimer } from "../hooks/useSessionTimer";

const STEP_LABELS: Record<string, string> = {
  TOKEN_ENTRY: "Identity verification", LOADING: "Loading ballot",
  BALLOT: "Cast your vote", REVIEW: "Confirm selections",
  CASTING: "Recording vote", RECEIPT: "Vote recorded", ERROR: "Session error",
};

export default function SessionHeader() {
  const { step, sessionId, ballotData } = useBoothStore();
  const { minutes, seconds, isLow } = useSessionTimer();
  const showTimer = sessionId && !["TOKEN_ENTRY","RECEIPT","ERROR"].includes(step);

  return (
    <>
      {/* Kenya flag stripe */}
      <div className="h-1.5 flex">
        <div className="flex-1" style={{ background: "#006600" }}/>
        <div className="flex-1" style={{ background: "#000" }}/>
        <div className="flex-1" style={{ background: "#BB0000" }}/>
      </div>

      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
            style={{ background: "#1e2d5e" }}>IE</div>
          <div>
            <p className="text-sm font-semibold text-slate-900">IEBC Election System</p>
            {ballotData?.booth_number && (
              <p className="text-xs text-slate-400">Booth {ballotData.booth_number}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Current step indicator */}
          <span className="text-xs font-medium text-slate-500 hidden sm:block">
            {STEP_LABELS[step] ?? step}
          </span>

          {/* Session timer */}
          {showTimer && minutes !== null && seconds !== null && (
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm font-semibold transition-colors ${
              isLow ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
            }`}>
              <span className={`w-2 h-2 rounded-full ${isLow ? "bg-red-500 animate-pulse" : "bg-green-500"}`}/>
              {String(minutes).padStart(2,"0")}:{String(seconds).padStart(2,"0")}
            </div>
          )}
        </div>
      </header>
    </>
  );
}
