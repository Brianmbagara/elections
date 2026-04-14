import { useState } from "react";
import { useBoothStore } from "../store/boothStore";

const POSITION_LABELS: Record<string, string> = {
  PRESIDENT: "President", GOVERNOR: "Governor", SENATOR: "Senator",
  WOMEN_REP: "Women Representative", MP: "Member of Parliament", MCA: "Member of County Assembly",
};
const POSITION_ORDER = ["PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA"];

interface Candidate {
  id: string; display_name: string; photo_url: string | null;
  position: string; party_id: string | null; party_abbreviation?: string; is_independent: boolean;
}

export default function BallotStep() {
  const { ballotData, selections, selectCandidate, deselectCandidate, setStep } = useBoothStore();
  const [activePos, setActivePos] = useState<string>(() => {
    for (const p of POSITION_ORDER) { if (ballotData?.ballot[p]?.length) return p; }
    return POSITION_ORDER[0];
  });
  const [clearConfirm, setClearConfirm] = useState<string | null>(null);

  if (!ballotData) return null;

  const positions = POSITION_ORDER.filter(p => p in ballotData.ballot);
  const candidates: Candidate[] = ballotData.ballot[activePos] ?? [];
  const selectedCount = Object.keys(selections).length;
  const allDone = positions.every(p => selections[p] || !ballotData.ballot[p]?.length);

  const handleSelect = (c: Candidate) => {
    if (selections[activePos]?.id === c.id) { setClearConfirm(c.id); return; }
    selectCandidate(activePos, c);
    setClearConfirm(null);
    const next = positions.find(p => p !== activePos && !selections[p] && ballotData.ballot[p]?.length);
    if (next) setTimeout(() => setActivePos(next), 250);
  };

  return (
    <div className="flex-1 flex overflow-hidden" style={{ background: "var(--booth-bg)" }}>

      {/* Left: Position tabs */}
      <div className="w-60 bg-white border-r border-slate-200 flex flex-col">
        {/* IEBC stripe */}
        <div className="h-1 flex">
          <div className="flex-1" style={{ background: "#006600" }}/><div className="flex-1" style={{ background: "#000" }}/><div className="flex-1" style={{ background: "#BB0000" }}/>
        </div>

        <div className="px-4 py-3 border-b border-slate-100">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Your ballot
          </p>
          <div className="mt-2 bg-slate-100 rounded-full h-2">
            <div className="h-2 rounded-full transition-all duration-500"
              style={{ width: `${(selectedCount / Math.max(positions.length, 1)) * 100}%`, background: "#15803d" }} />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">{selectedCount} of {positions.length} selected</p>
        </div>

        <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
          {positions.map(pos => {
            const sel = selections[pos];
            const isActive = activePos === pos;
            return (
              <button key={pos} onClick={() => setActivePos(pos)}
                className={`w-full text-left p-3 rounded-xl transition-colors ${
                  isActive ? "bg-[#eff6ff] border border-[#bfdbfe]" : "hover:bg-slate-50 border border-transparent"
                }`}>
                <p className={`text-xs font-semibold leading-tight ${isActive ? "text-[#1d4ed8]" : "text-slate-700"}`}>
                  {POSITION_LABELS[pos] ?? pos}
                </p>
                {sel ? (
                  <p className="text-xs text-[#15803d] mt-0.5 truncate font-medium">{sel.display_name}</p>
                ) : ballotData.ballot[pos]?.length > 0 ? (
                  <p className="text-xs text-amber-500 mt-0.5">Not selected</p>
                ) : (
                  <p className="text-xs text-slate-400 mt-0.5">No candidates</p>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100">
          <button onClick={() => setStep("REVIEW")} disabled={!allDone}
            className="booth-btn-primary disabled:opacity-40">
            Review &amp; confirm →
          </button>
          {!allDone && (
            <p className="text-xs text-center text-slate-400 mt-2">Select all positions to continue</p>
          )}
        </div>
      </div>

      {/* Right: Candidate cards */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            {POSITION_LABELS[activePos] ?? activePos}
          </h2>
          {selections[activePos] && (
            <p className="text-sm text-[#15803d] mt-0.5 font-medium flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"/></svg>
              {selections[activePos].display_name}
            </p>
          )}
        </div>

        {candidates.length === 0 ? (
          <div className="flex items-center justify-center h-40 bg-white rounded-2xl border border-slate-200">
            <p className="text-sm text-slate-400">No registered candidates for this position</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {candidates.map(c => {
              const isSelected = selections[activePos]?.id === c.id;
              const isClearConfirm = clearConfirm === c.id;
              return (
                <button key={c.id}
                  onClick={() => isClearConfirm ? (deselectCandidate(activePos), setClearConfirm(null)) : handleSelect(c)}
                  onBlur={() => setClearConfirm(null)}
                  className={`relative text-left rounded-2xl border-2 p-4 transition-all active:scale-95
                    focus:outline-none focus:ring-4 ${
                      isSelected
                        ? "border-[#1d4ed8] bg-[#eff6ff] focus:ring-[#bfdbfe]"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 focus:ring-slate-100"
                    }`}
                  style={{ minHeight: 160 }}>

                  {/* Checkmark */}
                  {isSelected && (
                    <div className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center"
                      style={{ background: "#1d4ed8" }}>
                      <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                      </svg>
                    </div>
                  )}

                  {/* Photo */}
                  <div className="mb-3">
                    {c.photo_url ? (
                      <img src={c.photo_url} alt={c.display_name}
                        className="w-full aspect-square rounded-xl object-cover border border-slate-100"/>
                    ) : (
                      <div className="w-full aspect-square rounded-xl flex items-center justify-center text-2xl font-bold"
                        style={{ background: isSelected ? "#dbeafe" : "#f1f5f9", color: isSelected ? "#1d4ed8" : "#94a3b8" }}>
                        {c.display_name[0]}
                      </div>
                    )}
                  </div>

                  <p className={`text-sm font-semibold leading-tight ${isSelected ? "text-[#1e3a8a]" : "text-slate-900"}`}>
                    {c.display_name}
                  </p>

                  <div className="mt-1.5">
                    {c.is_independent ? (
                      <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">Independent</span>
                    ) : c.party_abbreviation ? (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: "#dbeafe", color: "#1d4ed8" }}>{c.party_abbreviation}</span>
                    ) : null}
                  </div>

                  {/* Clear confirm overlay */}
                  {isClearConfirm && (
                    <div className="absolute inset-0 rounded-2xl flex items-center justify-center text-white text-sm font-semibold"
                      style={{ background: "rgba(220,38,38,0.9)" }}>
                      Tap again to deselect
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Accessibility hint */}
        <div className="mt-6 p-4 bg-[#f0fdf4] border border-[#86efac] rounded-xl text-sm text-[#15803d] flex gap-3 items-start">
          <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"/>
          </svg>
          <span>Need audio assistance? Press the speaker button on the booth panel to hear candidate names read aloud.</span>
        </div>
      </div>
    </div>
  );
}
