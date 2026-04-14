import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";
import type { CandidateResponse } from "../api/types";
import { POSITION_LABELS, STATUS_COLORS } from "../api/types";

export default function ApprovalsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const { data: pending = [], isLoading } = useQuery<CandidateResponse[]>(
    "pending-candidates",
    () => api.get<CandidateResponse[]>("/candidates?status_filter=PENDING"),
    { refetchInterval: 20_000 }
  );

  const approve = useMutation(
    (id: string) => api.patch(`/candidates/${id}/approve`, {}),
    {
      onSuccess: () => {
        qc.invalidateQueries("pending-candidates");
        setProcessingId(null);
      },
    }
  );

  const reject = useMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/candidates/${id}/reject`, { status: "REJECTED", reason }),
    {
      onSuccess: () => {
        qc.invalidateQueries("pending-candidates");
        setRejectingId(null);
        setReason("");
      },
    }
  );

  const eligibilityFlags = (c: CandidateResponse) => {
    const issues: string[] = [];
    if (c.meets_age_requirement === false) issues.push("Age");
    if (c.meets_citizenship_requirement === false) issues.push("Citizenship");
    if (c.meets_education_requirement === false) issues.push("Education");
    if (c.has_no_criminal_conviction === false) issues.push("Criminal record");
    return issues;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium text-gray-900">Pending approvals</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {pending.length} candidate{pending.length !== 1 ? "s" : ""} awaiting review
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-sm text-gray-400">Loading pending candidates...</div>
      ) : pending.length === 0 ? (
        <div className="text-center py-12 bg-white border border-gray-200 rounded-xl">
          <p className="text-sm font-medium text-gray-700">No pending candidates</p>
          <p className="text-xs text-gray-400 mt-1">All registrations have been reviewed.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pending.map((c) => {
            const issues = eligibilityFlags(c);
            const isApprovingThis = processingId === c.id && approve.isLoading;
            const isRejectingThis = rejectingId === c.id;

            return (
              <div key={c.id}
                className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
                {/* Candidate header */}
                <div className="flex items-start gap-4">
                  {c.photo_url ? (
                    <img src={c.photo_url} alt={c.display_name}
                      className="w-12 h-12 rounded-xl object-cover border border-gray-200 shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-teal-100 flex items-center justify-center
                      text-teal-700 font-medium text-base shrink-0">
                      {c.display_name[0]}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-gray-900">{c.display_name}</p>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[c.status]}`}>
                        {c.status}
                      </span>
                      {issues.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                          {issues.length} eligibility issue{issues.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 mt-0.5">
                      {POSITION_LABELS[c.position]}
                      {c.is_independent ? " — Independent" : ""}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Registered {format(parseISO(c.registered_at), "dd MMM yyyy HH:mm")}
                    </p>
                  </div>
                  <button
                    onClick={() => navigate(`/candidates/${c.id}`)}
                    className="text-xs text-teal-600 hover:underline shrink-0">
                    View full profile
                  </button>
                </div>

                {/* Eligibility issues warning */}
                {issues.length > 0 && (
                  <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-xs text-orange-800">
                    Potential issues: {issues.join(", ")}. Review full profile before approving.
                  </div>
                )}

                {/* Inline reject form */}
                {isRejectingThis && (
                  <div className="space-y-2 pt-2 border-t border-gray-100">
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={2}
                      placeholder="Rejection reason (required)..."
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400 resize-none"
                    />
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex gap-2 pt-2 border-t border-gray-100">
                  {!isRejectingThis ? (
                    <>
                      <button
                        onClick={() => { setProcessingId(c.id); approve.mutate(c.id); }}
                        disabled={isApprovingThis}
                        className="px-4 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50">
                        {isApprovingThis ? "Approving..." : "Approve"}
                      </button>
                      <button
                        onClick={() => { setRejectingId(c.id); setReason(""); }}
                        className="px-4 py-1.5 border border-red-300 text-red-700 text-sm rounded-lg hover:bg-red-50">
                        Reject
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => reject.mutate({ id: c.id, reason })}
                        disabled={!reason.trim() || reject.isLoading}
                        className="px-4 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50">
                        {reject.isLoading ? "Rejecting..." : "Confirm rejection"}
                      </button>
                      <button
                        onClick={() => { setRejectingId(null); setReason(""); }}
                        className="px-4 py-1.5 border border-gray-300 text-gray-600 text-sm rounded-lg hover:bg-gray-50">
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
