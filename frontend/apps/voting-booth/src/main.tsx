import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "react-query";

import TokenEntryStep from "./components/TokenEntryStep";
import BallotStep from "./components/BallotStep";
import ReviewStep from "./components/ReviewStep";
import CastingStep from "./components/CastingStep";
import ReceiptStep from "./components/ReceiptStep";
import ErrorStep from "./components/ErrorStep";
import SessionHeader from "./components/SessionHeader";
import { useBoothStore } from "./store/boothStore";

import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 0, refetchOnWindowFocus: false } },
});

function BoothApp() {
  const step = useBoothStore((s) => s.step);

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <SessionHeader />
      <main className="flex-1 flex flex-col">
        {step === "TOKEN_ENTRY" && <TokenEntryStep />}
        {step === "LOADING"     && <LoadingStep />}
        {step === "BALLOT"      && <BallotStep />}
        {step === "REVIEW"      && <ReviewStep />}
        {step === "CASTING"     && <CastingStep />}
        {step === "RECEIPT"     && <ReceiptStep />}
        {step === "ERROR"       && <ErrorStep />}
      </main>
    </div>
  );
}

function LoadingStep() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-600 font-medium">Verifying your token...</p>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BoothApp />
    </QueryClientProvider>
  </React.StrictMode>
);
