import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { api } from "../../../../shared/utils/apiClient";
import type { SystemPhase } from "../../../../shared/types";
import { useAuthStore } from "../store/authStore";

interface PhaseState {
  current_phase: SystemPhase;
  updated_at: string | null;
}

const PHASES: SystemPhase[] = [
  "SETUP", "REGISTRATION", "AUTHENTICATION", "VOTING", "COUNTING", "RESULTS", "AUDIT",
];

const PHASE_DESC: Record<SystemPhase, string> = {
  SETUP:          "Initial configuration — regions, stations, officials",
  REGISTRATION:   "Voter and candidate registration open",
  AUTHENTICATION: "Voter authentication and session preparation",
  VOTING:         "Polling stations active — votes being cast",
  COUNTING:       "Vote tallying and aggregation",
  RESULTS:        "Results transmission and winner declaration",
  AUDIT:          "Full audit and dispute resolution open",
};

const PHASE_COLOR: Record<SystemPhase, string> = {
  SETUP:          "bg-gray-100 text-gray-700 border-gray-300",
  REGISTRATION:   "bg-teal-100 text-teal-800 border-teal-300",
  AUTHENTICATION: "bg-blue-100 text-blue-800 border-blue-300",
  VOTING:         "bg-indigo-100 text-indigo-800 border-indigo-300",
  COUNTING:       "bg-amber-100 text-amber-800 border-amber-300",
  RESULTS:        "bg-green-100 text-green-800 border-green-300",
  AUDIT:          "bg-purple-100 text-purple-800 border-purple-300",
};

export default function PhaseControlPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [targetPhase, setTargetPhase] = useState<SystemPhase | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: phaseState } = useQuery<PhaseState>(
    "phase",
    () => api.get<PhaseState>("/admin/phase"),
    { refetchInterval: 10_000 }
  );

  const transition = useMutation(
    ({ new_phase, reason }: { new_phase: SystemPhase; reason: string }) =>
      api.post("/admin/phase/transition", { new_phase, reason }),
    {
      onSuccess: () => {
        qc.invalidateQueries("phase");
        setConfirmOpen(false);
        setTargetPhase(null);
        setReason("");
      },
    }
  );

  const canTransition = user?.role === "CHAIRPERSON";
  const currentIdx = PHASES.indexOf(phaseState?.current_phase ?? "REGISTRATION");

  const openConfirm = (phase: SystemPhase) => {
    setTargetPhase(phase);
    setConfirmOpen(true);
  };

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-xl font-medium text-gray-900">Phase control</h1>
        <p className="text-sm text-gray-500 mt-1">
          Only the IEBC Chairperson can advance the system phase. Phase transitions are one-way and permanently audited.
        </p>
      </div>

      {/* Current phase banner */}
      {phaseState && (
        <div className={`border rounded-xl p-5 ${PHASE_COLOR[phaseState.current_phase]}`}>
          <p className="text-xs font-medium uppercase tracking-wide opacity-70">Current phase</p>
          <p className="text-2xl font-medium mt-1">{phaseState.current_phase}</p>
          <p className="text-sm mt-1 opacity-75">{PHASE_DESC[phaseState.current_phase]}</p>
          {phaseState.updated_at && (
            <p className="text-xs mt-2 opacity-60">
              Last updated: {new Date(phaseState.updated_at).toLocaleString()}
            </p>
          )}
        </div>
      )}

      {/* Phase timeline */}
      <div className="space-y-2">
        <h2 className="text-sm font-medium text-gray-700">System phases</h2>
        {PHASES.map((phase, idx) => {
          const isPast    = idx < currentIdx;
          const isCurrent = idx === currentIdx;
          const isNext    = idx === currentIdx + 1;

          return (
            <div
              key={phase}
              className={`flex items-center gap-4 p-4 rounded-xl border transition-colors ${
                isCurrent ? "border-indigo-300 bg-indigo-50"
                : isPast   ? "border-gray-200 bg-gray-50 opacity-60"
                :            "border-gray-200 bg-white"
              }`}
            >
              {/* Step indicator */}
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium shrink-0 ${
                isCurrent ? "bg-indigo-600 text-white"
                : isPast   ? "bg-gray-400 text-white"
                :            "bg-gray-200 text-gray-500"
              }`}>
                {isPast ? "✓" : idx + 1}
              </div>

              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${isCurrent ? "text-indigo-800" : "text-gray-700"}`}>
                  {phase}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">{PHASE_DESC[phase]}</p>
              </div>

              {canTransition && isNext && (
                <button
                  onClick={() => openConfirm(phase)}
                  className="px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shrink-0"
                >
                  Advance to this phase
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Confirmation modal */}
      {confirmOpen && targetPhase && (
        <div style={{ minHeight: 320, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center" }}
          className="fixed inset-0 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md mx-4 shadow-xl">
            <h3 className="text-base font-medium text-gray-900 mb-1">
              Advance to {targetPhase}?
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              This action is irreversible and will be permanently recorded on the audit log. All affected endpoints will switch accordingly.
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason for transition <span className="text-red-500">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Provide an official reason..."
                rows={3}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            {transition.isError && (
              <p className="text-sm text-red-600 mb-3">{(transition.error as Error).message}</p>
            )}

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => { setConfirmOpen(false); setTargetPhase(null); setReason(""); }}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => reason.trim() && transition.mutate({ new_phase: targetPhase, reason })}
                disabled={!reason.trim() || transition.isLoading}
                className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {transition.isLoading ? "Transitioning..." : `Confirm — advance to ${targetPhase}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {!canTransition && (
        <p className="text-xs text-gray-400">
          Phase transitions require CHAIRPERSON role. Your current role ({user?.role}) has read-only access to this page.
        </p>
      )}
    </div>
  );
}
