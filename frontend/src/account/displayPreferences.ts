import { useCallback, useSyncExternalStore } from "react";

export const defaultAreaKey = "gmf-default-area";
export const densityKey = "gmf-density";
export const themeKey = "gmf-theme";
export const notifyRealtimeKey = "gmf-notify-realtime";
export const notifyDigestKey = "gmf-notify-digest";
type NotificationPreference = typeof notifyRealtimeKey | typeof notifyDigestKey;
const preferenceEvent = "gmf-preference-change";

export function readPreference(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event(preferenceEvent));
    return true;
  } catch {
    return false;
  }
}

export function applyDensity(value: string | null) {
  document.documentElement.dataset.density = value === "compact" ? "compact" : "comfortable";
}

export function applyTheme(theme: string | null) {
  document.documentElement.dataset.theme = theme === "dark" ? "dark" : "";
}

function subscribe(listener: () => void) {
  window.addEventListener(preferenceEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(preferenceEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useNotificationPreference(key: NotificationPreference) {
  const getSnapshot = useCallback(() => readPreference(key) !== "off", [key]);
  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
