import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { format, parseISO } from "date-fns";
import { api } from "../../../../shared/utils/apiClient";
import type { CandidateResponse } from "../api/types";
import { POSITION_LABELS, STATUS_COLORS } from "../api/types";
import { useAuthStore } from "../store/authStore";

const CAN_APPROVE = ["REGIONAL_COORDINATOR","COMMISSIONER","CHAIRPERSON"];

export default function CandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const canApprove = CAN_APPROVE.includes(user?.role ?? "");

  const [rejectReason, setRejectReason] = useState("");
  const [showRejectForm, setShowRejectForm] = useState(false);

  const { data: candidate, isLoading } = useQuery<CandidateResponse>(
    ["candidate", id],
    () => api.get<CandidateResponse>(`/candidates/${id}`)
  );

  const approve = useMutation(
    () => api.patch(`/candidates/${id}/approve`, {}),
    {
      onSuccess: () => {
        qc.invalidateQueries(["candidate", id]);
        qc.invalidateQueries("candidates");
      },
    }
  );

  const reject = useMutation(
    () => api.patch(`/candidates/${id}/reject`, {
      status: "REJECTED",
      reason: rejectReason,
    }),
    {
      onSuccess: () => {
        qc.invalidateQueries(["candidate", id]);
        qc.invalidateQueries("candidates");
        setShowRejectForm(false);
        setRejectReason("");
      },
    }
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-48">
        <p className="text-sm text-gray-400">Loading candidate...</p>
      </div>
    );
  }

  if (!candidate) {
    return (
      <div className="flex items-center justify-center h-48">
        <p className="text-sm text-red-600">Candidate not found</p>
      </div>
    );
  }

  const eligibilityFields = [
    { key: "meets_age_requirement",          label: "Age requirement" },
    { key: "meets_citizenship_requirement",  label: "Citizenship" },
    { key: "meets_education_requirement",    label: "Education qualification" },
    { key: "has_no_criminal_conviction",     label: "No criminal conviction" },
  ] as const;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Back */}
      <button onClick={() => navigate("/candidates")}
        className="text-sm text-teal-600 hover:underline">
        ← Back to candidates
      </button>

      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 flex items-start gap-5">
        {candidate.photo_url ? (
          <img src={candidate.photo_url} alt={candidate.display_name}
            className="w-20 h-20 rounded-xl object-cover border border-gray-200 shrink-0" />
        ) : (
          <div className="w-20 h-20 rounded-xl bg-teal-100 flex items-center justify-center
            text-teal-700 text-2xl font-medium shrink-0">
            {candidate.display_name[0]}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-lg font-medium text-gray-900">{candidate.display_name}</h1>
              <p className="text-sm text-gray-500 mt-0.5">{POSITION_LABELS[candidate.position]}</p>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 ${STATUS_COLORS[candidate.status]}`}>
              {candidate.status}
            </span>
          </div>

          <div className="mt-3 flex gap-4 text-xs text-gray-500">
            <span>{candidate.is_independent ? "Independent" : "Party candidate"}</span>
            <span>Registered {format(parseISO(candidate.registered_at), "dd MMM yyyy")}</span>
          </div>
        </div>
      </div>

      {/* Eligibility checklist */}
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-sm font-medium text-gray-700 mb-4">Eligibility checks</h2>
        <div className="space-y-2">
          {eligibilityFields.map(({ key, label }) => {
            const value = candidate[key];
            return (
              <div key={key} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                <span className="text-sm text-gray-700">{label}</span>
                {value === null || value === undefined ? (
                  <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">Not verified</span>
                ) : value ? (
                  <span className="text-xs text-green-700 bg-green-100 px-2 py-0.5 rounded-full">Confirmed</span>
                ) : (
                  <span className="text-xs text-red-700 bg-red-100 px-2 py-0.5 rounded-full">Does not meet</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Rejection reason */}
      {candidate.status === "REJECTED" && candidate.rejection_reason && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-sm font-medium text-red-800 mb-1">Rejection reason</p>
          <p className="text-sm text-red-700">{candidate.rejection_reason}</p>
        </div>
      )}

      {/* Approval actions */}
      {canApprove && candidate.status === "PENDING" && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-medium text-gray-700">Review decision</h2>

          {(approve.isError || reject.isError) && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {((approve.error ?? reject.error) as Error)?.message}
            </div>
          )}

          {!showRejectForm ? (
            <div className="flex gap-3">
              <button
                onClick={() => approve.mutate()}
                disabled={approve.isLoading}
                className="flex-1 py-2.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50">
                {approve.isLoading ? "Approving..." : "Approve candidate"}
              </button>
              <button
                onClick={() => setShowRejectForm(true)}
                className="flex-1 py-2.5 border border-red-300 text-red-700 rounded-lg text-sm font-medium hover:bg-red-50">
                Reject candidate
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Rejection reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                  placeholder="Provide a clear constitutional or legal reason..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400 resize-none"
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => reject.mutate()}
                  disabled={!rejectReason.trim() || reject.isLoading}
                  className="flex-1 py-2.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50">
                  {reject.isLoading ? "Rejecting..." : "Confirm rejection"}
                </button>
                <button
                  onClick={() => { setShowRejectForm(false); setRejectReason(""); }}
                  className="px-4 py-2.5 border border-gray-300 text-gray-600 rounded-lg text-sm hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* IDs for audit */}
      <div className="text-xs text-gray-400 space-y-0.5 font-mono">
        <p>Candidate ID: {candidate.id}</p>
        <p>Region ID: {candidate.region_id}</p>
        {candidate.party_id && <p>Party ID: {candidate.party_id}</p>}
      </div>
    </div>
  );
}
