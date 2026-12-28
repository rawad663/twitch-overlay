"use client";

import { useEffect, useState } from "react";

/**
 * Steps through `length` items every `ms`, with a half-second `out` phase
 * before each step so the caller can crossfade instead of popping.
 */
export function useRotation(length: number, ms: number) {
  const [i, setI] = useState(0);
  const [out, setOut] = useState(false);

  useEffect(() => {
    let fade: ReturnType<typeof setTimeout> | null = null;
    const id = setInterval(() => {
      setOut(true);
      fade = setTimeout(() => {
        setI((n) => (n + 1) % Math.max(1, length));
        setOut(false);
      }, 500);
    }, ms);
    return () => {
      clearInterval(id);
      if (fade) clearTimeout(fade);
    };
  }, [length, ms]);

  return { i: i % Math.max(1, length), out };
}
