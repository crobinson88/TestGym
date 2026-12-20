import { useCallback, useState } from "react";
import { PINNED_STORAGE_KEY, pinModule, resolvePinned, type ModuleKey } from "@/lib/modules";

function read(): ModuleKey[] {
  try {
    return resolvePinned(localStorage.getItem(PINNED_STORAGE_KEY));
  } catch {
    return resolvePinned(null);
  }
}

// The three bottom-nav tabs, remembered per device.
export function usePinned() {
  const [pinned, setPinned] = useState<ModuleKey[]>(read);
  const pin = useCallback((key: ModuleKey, slot: number) => {
    setPinned((prev) => {
      const next = pinModule(prev, key, slot);
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked: the choice just won't persist */
      }
      return next;
    });
  }, []);
  return { pinned, pin };
}
