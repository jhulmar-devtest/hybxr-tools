import { useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";

const KEY = "hybxr-theme";
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system"; // storage blocked: just follow the system
  }
}

let preference: ThemePreference = "system";

function resolve(pref: ThemePreference): "light" | "dark" {
  if (pref !== "system") return pref;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function apply() {
  const theme = resolve(preference);
  document.documentElement.dataset.theme = theme;
  // Colours the browser UI (address bar on mobile) to match the header.
  let meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = theme === "dark" ? "#161d29" : "#ffffff";
}

function notify() {
  listeners.forEach((listener) => listener());
}

/** Call once before React renders so the first paint already has the right theme. */
export function initTheme() {
  preference = readPreference();
  apply();
  // While on "System", follow the OS live.
  window
    .matchMedia?.("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (preference === "system") apply();
    });
  // Keep other open tabs in sync.
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    preference = readPreference();
    apply();
    notify();
  });
}

export function setThemePreference(next: ThemePreference) {
  preference = next;
  try {
    if (next === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    /* ignore: the choice still applies for this visit */
  }
  apply();
  notify();
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => preference,
    () => "system",
  );
}
