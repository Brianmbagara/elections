import { create } from "zustand";

interface BallotCandidate {
  id: string;
  display_name: string;
  photo_url: string | null;
  position: string;
  party_id: string | null;
  party_abbreviation?: string;
  is_independent: boolean;
}

interface BallotData {
  session_id: string;
  region_id: string;
  booth_number: number | null;
  expires_at: string;
  ballot: Record<string, BallotCandidate[]>;
}

interface VoteReceipt {
  vote_record_id: string;
  session_id: string;
  positions_voted: string[];
  cast_at: string;
  blockchain_tx_ids: Record<string, string>;
}

type BoothStep = "TOKEN_ENTRY" | "LOADING" | "BALLOT" | "REVIEW" | "CASTING" | "RECEIPT" | "ERROR";

interface BoothState {
  step: BoothStep;
  tokenId: string;
  sessionId: string | null;
  ballotData: BallotData | null;
  selections: Record<string, BallotCandidate>;  // position -> candidate
  receipt: VoteReceipt | null;
  error: string | null;
  expiresAt: Date | null;

  setStep: (step: BoothStep) => void;
  setTokenId: (id: string) => void;
  setSession: (sessionId: string, expiresAt: string) => void;
  setBallot: (data: BallotData) => void;
  selectCandidate: (position: string, candidate: BallotCandidate) => void;
  deselectCandidate: (position: string) => void;
  setReceipt: (receipt: VoteReceipt) => void;
  setError: (msg: string) => void;
  reset: () => void;
}

const initialState = {
  step: "TOKEN_ENTRY" as BoothStep,
  tokenId: "",
  sessionId: null,
  ballotData: null,
  selections: {},
  receipt: null,
  error: null,
  expiresAt: null,
};

export const useBoothStore = create<BoothState>((set) => ({
  ...initialState,

  setStep: (step) => set({ step }),
  setTokenId: (tokenId) => set({ tokenId }),
  setSession: (sessionId, expiresAt) =>
    set({ sessionId, expiresAt: new Date(expiresAt) }),
  setBallot: (ballotData) => set({ ballotData }),
  selectCandidate: (position, candidate) =>
    set((s) => ({ selections: { ...s.selections, [position]: candidate } })),
  deselectCandidate: (position) =>
    set((s) => {
      const next = { ...s.selections };
      delete next[position];
      return { selections: next };
    }),
  setReceipt: (receipt) => set({ receipt }),
  setError: (error) => set({ error, step: "ERROR" }),
  reset: () => set(initialState),
}));
