import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "react-query";
import { api } from "../../../../shared/utils/apiClient";
import type { Region, Party as PartyType } from "../../../../shared/types";
import type { CandidateResponse, ElectionPosition } from "../api/types";
import {
  POSITION_LABELS,
  POSITION_REGION_TYPE,
} from "../api/types";

const POSITIONS = Object.keys(POSITION_LABELS) as ElectionPosition[];

const schema = z.object({
  full_name:      z.string().min(2, "Full name required"),
  national_id:    z.string().min(6, "National ID required"),
  date_of_birth:  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  display_name:   z.string().min(2, "Display name required"),
  position:       z.enum(POSITIONS as [ElectionPosition, ...ElectionPosition[]]),
  region_id:      z.string().uuid("Select a region"),
  party_id:       z.string().uuid().optional(),
  is_independent: z.boolean().default(false),
});

type FormValues = z.infer<typeof schema>;

export default function RegisterCandidatePage() {
  const [success, setSuccess]         = useState<CandidateResponse | null>(null);
  const [photoFile, setPhotoFile]     = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [selectedPosition, setSelectedPosition] = useState<ElectionPosition | "">("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const requiredRegionType = selectedPosition
    ? POSITION_REGION_TYPE[selectedPosition as ElectionPosition]
    : null;

  const { data: regions = [] } = useQuery<Region[]>(
    ["regions", requiredRegionType],
    () => api.get<Region[]>(`/regions${requiredRegionType ? `?region_type=${requiredRegionType}` : ""}`),
    { enabled: !!requiredRegionType }
  );

  const { data: parties = [] } = useQuery<PartyType[]>(
    "parties",
    () => api.get<PartyType[]>("/candidates/parties")
  );

  const {
    register, handleSubmit, reset, watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const isIndependent = watch("is_independent");
  const position = watch("position");
  if (position !== selectedPosition) setSelectedPosition(position ?? "");

  const mutation = useMutation(async (data: FormValues) => {
    const formData = new FormData();
    Object.entries(data).forEach(([k, v]) => {
      if (v !== undefined && v !== null) formData.append(k, String(v));
    });
    if (photoFile) formData.append("photo", photoFile);

    const res = await fetch(
      `${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1"}/candidates`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionStorage.getItem("election_access_token") ?? ""}`,
        },
        body: formData,
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Unknown error" }));
      throw new Error(err.detail);
    }
    return res.json() as Promise<CandidateResponse>;
  }, {
    onSuccess: (data) => {
      setSuccess(data);
      reset();
      setPhotoFile(null);
      setPhotoPreview(null);
    },
  });

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  if (success) {
    return (
      <div className="max-w-lg mx-auto mt-8">
        <div className="bg-green-50 border border-green-200 rounded-xl p-6">
          <h2 className="text-base font-medium text-green-800 mb-3">Candidate registered</h2>
          <div className="flex items-center gap-4 mb-4">
            {success.photo_url ? (
              <img src={success.photo_url} alt={success.display_name}
                className="w-16 h-16 rounded-full object-cover border-2 border-green-300" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-green-200 flex items-center justify-center text-green-700 text-xl font-medium">
                {success.display_name[0]}
              </div>
            )}
            <div>
              <p className="font-medium text-green-900">{success.display_name}</p>
              <p className="text-sm text-green-700">{POSITION_LABELS[success.position]}</p>
              <span className="inline-block mt-1 px-2 py-0.5 bg-amber-100 text-amber-800 text-xs rounded-full">
                {success.status}
              </span>
            </div>
          </div>
          <dl className="text-sm space-y-1 text-green-700">
            <div><dt className="inline font-medium">Candidate ID: </dt><dd className="inline font-mono text-xs">{success.id}</dd></div>
            <div><dt className="inline font-medium">Age eligible: </dt><dd className="inline">{success.meets_age_requirement ? "Yes" : "No — requires review"}</dd></div>
          </dl>
          <button onClick={() => setSuccess(null)}
            className="mt-4 px-4 py-2 bg-teal-600 text-white rounded-lg text-sm hover:bg-teal-700">
            Register another candidate
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-xl font-medium text-gray-900 mb-6">Register new candidate</h1>

      {mutation.isError && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {(mutation.error as Error).message}
        </div>
      )}

      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-6">

        {/* Personal details */}
        <Section title="Personal details">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Full name (as on ID)" error={errors.full_name?.message} span={2}>
              <input {...register("full_name")} className={inp(!!errors.full_name)}
                placeholder="Official full name" />
            </Field>
            <Field label="National ID" error={errors.national_id?.message}>
              <input {...register("national_id")} className={inp(!!errors.national_id)} />
            </Field>
            <Field label="Date of birth" error={errors.date_of_birth?.message}>
              <input type="date" {...register("date_of_birth")} className={inp(!!errors.date_of_birth)} />
            </Field>
            <Field label="Display name (for ballot)" error={errors.display_name?.message} span={2}>
              <input {...register("display_name")} className={inp(!!errors.display_name)}
                placeholder="Name shown on ballot paper" />
            </Field>
          </div>
        </Section>

        {/* Election details */}
        <Section title="Election details">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Position" error={errors.position?.message}>
              <select {...register("position")} className={inp(!!errors.position)}>
                <option value="">Select position...</option>
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>{POSITION_LABELS[p]}</option>
                ))}
              </select>
            </Field>

            <Field label={`Region (${requiredRegionType ?? "select position first"})`}
              error={errors.region_id?.message}>
              <select {...register("region_id")} disabled={!requiredRegionType}
                className={inp(!!errors.region_id)}>
                <option value="">Select region...</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </Field>

            <Field label="Party affiliation" error={errors.party_id?.message}>
              <select {...register("party_id")} disabled={isIndependent}
                className={inp(false)}>
                <option value="">Select party...</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.abbreviation})</option>
                ))}
              </select>
            </Field>

            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" {...register("is_independent")}
                  className="w-4 h-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500" />
                Standing as independent
              </label>
            </div>
          </div>
        </Section>

        {/* Photo upload */}
        <Section title="Candidate photo">
          <div className="flex items-start gap-5">
            <div className="shrink-0">
              {photoPreview ? (
                <img src={photoPreview} alt="Preview"
                  className="w-24 h-24 rounded-xl object-cover border-2 border-teal-300" />
              ) : (
                <div className="w-24 h-24 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50
                  flex items-center justify-center text-xs text-gray-400 text-center leading-tight p-2">
                  Photo preview
                </div>
              )}
            </div>
            <div className="flex-1">
              <p className="text-sm text-gray-600 mb-2">
                Upload a clear, recent photo. Displayed on ballot for voter identification.
              </p>
              <p className="text-xs text-gray-400 mb-3">JPEG, PNG or WebP · Max 5 MB</p>
              <button type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                {photoFile ? `Change photo — ${photoFile.name}` : "Choose photo..."}
              </button>
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp"
                className="hidden" onChange={handlePhotoChange} />
            </div>
          </div>
        </Section>

        {/* Eligibility checklist */}
        <Section title="Eligibility declaration">
          <p className="text-xs text-gray-500 mb-3">
            Confirm the candidate meets all constitutional requirements. These will be reviewed by a Commissioner.
          </p>
          <div className="space-y-2">
            {[
              { label: "Meets minimum age requirement for this position" },
              { label: "Is a Kenyan citizen" },
              { label: "Meets education / academic qualifications" },
              { label: "Has no disqualifying criminal conviction" },
            ].map((item) => (
              <label key={item.label}
                className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg text-sm text-gray-700 cursor-pointer hover:bg-teal-50">
                <input type="checkbox" className="w-4 h-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500" />
                {item.label}
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-2">
            These declarations are recorded in the audit log and reviewed during approval.
          </p>
        </Section>

        <button type="submit" disabled={mutation.isLoading}
          className="w-full py-3 bg-teal-600 text-white rounded-xl font-medium hover:bg-teal-700 disabled:opacity-50">
          {mutation.isLoading ? "Submitting registration..." : "Submit candidate registration"}
        </button>
      </form>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <h2 className="text-sm font-medium text-gray-700 mb-4 pb-3 border-b border-gray-100">{title}</h2>
      {children}
    </div>
  );
}

function Field({
  label, error, children, span,
}: {
  label: string; error?: string; children: React.ReactNode; span?: number;
}) {
  return (
    <div className={span === 2 ? "col-span-2" : ""}>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

const inp = (err: boolean) =>
  `w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 ${
    err ? "border-red-400 bg-red-50" : "border-gray-300"
  }`;
