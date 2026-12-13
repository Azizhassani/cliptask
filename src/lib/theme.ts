import { useEffect, useState } from "react";
import type { ThemePreference } from "@/lib/api";

const STORAGE_KEY = "cliptask-color-scheme";

function preferenceToMeta(pref: ThemePreference): string {
  if (pref === "light") return "light";
  if (pref === "dark") return "dark";
  return "light dark";
}

export function applyTheme(pref: ThemePreference) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  );
  const content = preferenceToMeta(pref);
  if (meta) {
    meta.content = content;
  }
  try {
    if (pref === "system") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, content);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function useSystemColorScheme(): "dark" | "light" {
  const [scheme, setScheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  });

  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setScheme(mql.matches ? "dark" : "light");
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  return scheme;
}
