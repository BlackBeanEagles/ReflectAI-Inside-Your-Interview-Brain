"use client";

// One source of truth for light/dark.
//
// The theme is read by two components that must never disagree -- the
// header toggle and the command palette, which both show the *opposite*
// theme as their label. Two useState copies would drift the moment either
// one flipped it, so this is a module-level store with subscribers and
// useSyncExternalStore on top, which is what React offers for exactly this
// shape of shared, non-prop state.
//
import { useSyncExternalStore } from "react";

import { writeString } from "./safe-storage";

export type Theme = "light" | "dark";

const THEME_KEY = "reflectinterview_theme";

// The server defaults to midnight. An explicit light preference takes effect before hydration.
let current: Theme =
  typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";

const listeners = new Set<() => void>();

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getSnapshot(): Theme {
  return current;
}

function getServerSnapshot(): Theme {
  return "dark";
}

export function setTheme(theme: Theme): void {
  current = theme;
  document.documentElement.setAttribute("data-theme", theme);
  // A private window can't persist the choice; the theme still applies for
  // this tab, which is the part the user actually asked for.
  writeString(THEME_KEY, theme);
  listeners.forEach((fn) => fn());
}

export function toggleTheme(): void {
  setTheme(current === "dark" ? "light" : "dark");
}

/** The current theme, and a toggle. Safe to call from any client component. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { theme, toggle: toggleTheme };
}
