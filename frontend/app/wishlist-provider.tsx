"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import {
  removeWishlistItem,
  restoreWishlist,
  serializeWishlist,
  toggleWishlistItem,
  WISHLIST_STORAGE_KEY,
  type WishlistItem,
} from "@/lib/wishlist.mts";

type Snapshot = { items: WishlistItem[]; ready: boolean };
type WishlistContextValue = Snapshot & {
  toggle: (item: WishlistItem) => void;
  remove: (id: string) => void;
  clear: () => void;
};

const serverSnapshot: Snapshot = { items: [], ready: false };
let snapshot = serverSnapshot;
let restored = false;
const listeners = new Set<() => void>();
const Context = createContext<WishlistContextValue | null>(null);

function emit(items: WishlistItem[], ready = snapshot.ready) {
  snapshot = { items, ready };
  if (ready) {
    try { window.localStorage.setItem(WISHLIST_STORAGE_KEY, serializeWishlist(items)); } catch { /* Keep the in-memory list usable. */ }
  }
  listeners.forEach((listener) => listener());
}

function restoreFromStorage() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  let items: WishlistItem[] = [];
  try { items = restoreWishlist(window.localStorage.getItem(WISHLIST_STORAGE_KEY)); } catch { items = []; }
  snapshot = { items, ready: true };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  restoreFromStorage();
  const onStorage = (event: StorageEvent) => {
    if (event.key !== WISHLIST_STORAGE_KEY && event.key !== null) return;
    snapshot = { items: restoreWishlist(event.newValue), ready: true };
    listeners.forEach((notify) => notify());
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const current = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  const toggle = useCallback((item: WishlistItem) => emit(toggleWishlistItem(snapshot.items, item)), []);
  const remove = useCallback((id: string) => emit(removeWishlistItem(snapshot.items, id)), []);
  const clear = useCallback(() => emit([]), []);
  const value = useMemo(() => ({ ...current, toggle, remove, clear }), [current, toggle, remove, clear]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWishlist() {
  const value = useContext(Context);
  if (!value) throw new Error("useWishlist must be used inside WishlistProvider.");
  return value;
}
