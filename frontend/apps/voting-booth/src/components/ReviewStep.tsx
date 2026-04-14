import { useBoothStore } from "../store/boothStore";

const POSITION_LABELS: Record<string, string> = {
  PRESIDENT: "President", GOVERNOR: "Governor", SENATOR: "Senator",
  WOMEN_REP: "Women Representative", MP: "Member of Parliament", MCA: "Member of County Assembly",
};
const POSITION_ORDER = ["PRESIDENT","GOVERNOR","SENATOR","WOMEN_REP","MP","MCA"];

export default function ReviewStep() {
  const { selections, setStep, ballotData } = useBoothStore();
  const positions = POSITION_ORDER.filter(p => p in (ballotData?.ballot ?? {}));
  const selected = positions.filter(p => selections[p]);
  const skipped  = positions.filter(p => !selections[p] && (ballotData?.ballot[p]?.length ?? 0) > 0);

  return (
    <div className="flex-1 flex items-start justify-center p-6 overflow-y-auto" style={{ background: "var(--booth-bg)" }}>
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center" style={{ background: "#fef9c3" }}>
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="#d97706" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
            </svg>
          </div>
          <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Review your selections
          </h1>
          <p className="text-sm text-slate-500 mt-1 leading-relaxed">
            Please verify all your choices carefully before submitting.
          </p>
        </div>

        {/* Selections */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-4" style={{ boxShadow: "0 2px 12px 0 rgba(0,0,0,0.06)" }}>
          <div className="px-5 py-3 border-b border-slate-100" style={{ background: "#f8faff" }}>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full" style={{ background: "#1d4ed8" }} />
              <p className="text-sm font-semibold text-slate-700">Your selections ({selected.length})</p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {selected.map(pos => {
              const c = selections[pos];
              return (
                <div key={pos} className="flex items-center gap-4 p-4">
                  {c.photo_url ? (
                    <img src={c.photo_url} alt={c.display_name} className="w-12 h-12 rounded-xl object-cover shrink-0"/>
                  ) : (
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-base shrink-0"
                      style={{ background: "#dbeafe", color: "#1d4ed8" }}>{c.display_name[0]}</div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-400 uppercase tracking-wider">{POSITION_LABELS[pos] ?? pos}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{c.display_name}</p>
                    {c.party_abbreviation && !c.is_independent && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full mt-0.5 inline-block"
                        style={{ background: "#dbeafe", color: "#1d4ed8" }}>{c.party_abbreviation}</span>
                    )}
                    {c.is_independent && (
                      <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full mt-0.5 inline-block">Independent</span>
                    )}
                  </div>
                  <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: "#dcfce7" }}>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="#15803d" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Skipped positions */}
        {skipped.length > 0 && (
          <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <p className="text-sm font-semibold text-amber-800 mb-1">You have not selected candidates for:</p>
            <ul className="text-sm text-amber-700 space-y-0.5">
              {skipped.map(p => <li key={p}>• {POSITION_LABELS[p] ?? p}</li>)}
            </ul>
            <p className="text-xs text-amber-600 mt-2">Your vote for these positions will not be counted.</p>
          </div>
        )}

        {/* Final warning */}
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          <p className="font-semibold mb-1">Your vote is permanent and cannot be changed</p>
          <p>Once submitted, your selections are encrypted and written to the blockchain ledger.</p>
        </div>

        <div className="flex gap-3">
          <button onClick={() => setStep("BALLOT")} className="booth-btn-secondary flex-1">
            ← Change selections
          </button>
          <button onClick={() => setStep("CASTING")} className="booth-btn-submit flex-1">
            Submit my vote ✓
          </button>
        </div>
      </div>
    </div>
  );
}
