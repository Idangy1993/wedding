"use client";

import { useEffect, useState } from "react";

function useMatchMedia(query: string, initial: boolean) {
  const [matches, setMatches] = useState(initial);

  useEffect(() => {
    const media = window.matchMedia(query);
    function update() {
      setMatches(media.matches);
    }
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

export function useIsMobile() {
  return useMatchMedia("(max-width: 767px)", false);
}

export function usePrefersReducedMotion() {
  return useMatchMedia("(prefers-reduced-motion: reduce)", false);
}
