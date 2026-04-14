import { useState, useEffect, useCallback } from "react";
import { useBoothStore } from "../store/boothStore";

export function useSessionTimer() {
  const { expiresAt, sessionId, setError, setStep } = useBoothStore();
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const tick = useCallback(() => {
    if (!expiresAt) return;
    const diff = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
    if (diff <= 0) {
      setError("Your voting session has expired. Please ask an officer to re-verify you.");
    } else {
      setSecondsLeft(diff);
    }
  }, [expiresAt, setError]);

  useEffect(() => {
    if (!sessionId || !expiresAt) return;
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [sessionId, expiresAt, tick]);

  const minutes = secondsLeft !== null ? Math.floor(secondsLeft / 60) : null;
  const seconds = secondsLeft !== null ? secondsLeft % 60 : null;
  const isLow = secondsLeft !== null && secondsLeft < 120;

  return { secondsLeft, minutes, seconds, isLow };
}
