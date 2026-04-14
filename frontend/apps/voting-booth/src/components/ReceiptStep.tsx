import { useBoothStore } from "../store/boothStore";
import { format, parseISO } from "date-fns";

const POSITION_LABELS: Record<string, string> = {
  PRESIDENT: "President", GOVERNOR: "Governor", SENATOR: "Senator",
  WOMEN_REP: "Women Representative", MP: "Member of Parliament", MCA: "Member of County Assembly",
};

export default function ReceiptStep() {
  const { receipt, reset } = useBoothStore();
  if (!receipt) return null;

  return (
    <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto" style={{ background: "var(--booth-bg)" }}>
      <div className="w-full max-w-lg">
        {/* Success header */}
        <div className="text-center mb-6">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ background: "#dcfce7" }}>
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="#15803d" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Vote Successfully Recorded
          </h1>
          <p className="text-slate-500 text-sm leading-relaxed max-w-sm mx-auto">
            Your selections have been encrypted and permanently written to the Hyperledger Fabric blockchain.
            They cannot be changed or deleted.
          </p>
        </div>

        {/* Receipt card */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-4"
          style={{ boxShadow: "0 4px 24px 0 rgba(0,0,0,0.08)" }}>
          {/* Green header */}
          <div className="px-5 py-3 border-b border-green-100 flex items-center justify-between"
            style={{ background: "#f0fdf4" }}>
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
              </svg>
              <p className="text-sm font-semibold text-green-800">Blockchain confirmation</p>
            </div>
            <p className="text-xs text-green-600">{format(parseISO(receipt.cast_at), "dd MMM yyyy HH:mm")}</p>
          </div>

          <div className="p-5 space-y-4">
            {/* Positions voted */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Positions recorded ({receipt.positions_voted.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {receipt.positions_voted.map(p => (
                  <span key={p} className="px-3 py-1 text-xs font-semibold rounded-full"
                    style={{ background: "#dbeafe", color: "#1d4ed8" }}>
                    {POSITION_LABELS[p] ?? p}
                  </span>
                ))}
              </div>
            </div>

            {/* TX IDs */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Blockchain transaction IDs
              </p>
              <div className="bg-slate-50 rounded-xl p-3 space-y-2">
                {Object.entries(receipt.blockchain_tx_ids).map(([pos, txId]) => (
                  <div key={pos} className="flex items-start gap-2">
                    <div className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                      style={{ background: "#dcfce7" }}>
                      <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#16a34a" }}/>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">{POSITION_LABELS[pos] ?? pos}</p>
                      <p className="text-xs font-mono text-slate-700 break-all mt-0.5">{String(txId)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* IDs */}
            <div className="pt-3 border-t border-slate-100 space-y-1">
              <p className="text-xs text-slate-400 font-mono">Record: {receipt.vote_record_id}</p>
              <p className="text-xs text-slate-400 font-mono">Session: {receipt.session_id}</p>
            </div>
          </div>
        </div>

        {/* Anonymity note */}
        <div className="mb-5 p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 leading-relaxed">
          <p className="font-semibold mb-1">Your privacy is protected</p>
          Your vote is anonymous — it cannot be linked to your identity. The transaction IDs above
          allow auditors to verify your vote was correctly recorded without revealing what you voted for.
        </div>

        <button onClick={reset} className="booth-btn-primary">
          Finish — End this session
        </button>
        <p className="text-center text-sm text-slate-400 mt-4">
          Please step away from the booth. Thank you for exercising your democratic right.
        </p>
      </div>
    </div>
  );
}
