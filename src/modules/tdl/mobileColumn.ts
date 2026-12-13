// On a phone the List View shows one column at a time, picked from a chip row
// and remembered per device. A remembered column that isn't on the board today
// (a deleted category, or an empty mirror while filtering) falls back to the
// first one shown, so the picker never points at nothing.
export const MOBILE_COLUMN_KEY = "tdl:mobileColumn";

export function resolveMobileColumn(stored: string | null, available: readonly string[]): string | null {
  if (available.length === 0) return null;
  return stored && available.includes(stored) ? stored : available[0];
}

export function loadMobileColumn(): string | null {
  try {
    return localStorage.getItem(MOBILE_COLUMN_KEY);
  } catch {
    return null;
  }
}

export function saveMobileColumn(key: string): void {
  try {
    localStorage.setItem(MOBILE_COLUMN_KEY, key);
  } catch {
    // per-device convenience only
  }
}
