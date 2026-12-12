import { useCallback, useEffect, useState } from 'react';

/**
 * Manages a per-second countdown timer for rate-limited actions such as OTP resends.
 */
export function useCooldown(initialSeconds = 0) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const isCoolingDown = seconds > 0;

  useEffect(() => {
    if (!isCoolingDown) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isCoolingDown]);

  const reset = useCallback((nextSeconds: number) => {
    setSeconds(nextSeconds);
  }, []);

  return { seconds, isCoolingDown, reset };
}
