"use client";

import { useEffect, useRef } from "react";

/**
 * Tells a panel whether it is still what the person sees. A save can finish after they
 * have left with the Back button, and must not close or change what is open by then.
 */
export function useStillOpen(): () => boolean {
  const address = useRef<string>(null);
  useEffect(() => {
    address.current = window.location.href;
    return () => {
      address.current = null;
    };
  }, []);
  return () => address.current === window.location.href;
}
