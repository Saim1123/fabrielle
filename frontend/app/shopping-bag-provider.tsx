"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";

import {
  addShoppingBagItem,
  calculateShoppingBagSubtotalCents,
  clearShoppingBag,
  removeShoppingBagItem,
  restoreShoppingBag,
  serializeShoppingBag,
  setShoppingBagQuantity,
  SHOPPING_BAG_STORAGE_KEY,
  type AddShoppingBagResult,
  type BagValidation,
  type NewShoppingBagItem,
  type ShoppingBagItem,
} from "@/lib/shopping-bag.mts";

type ShoppingBagContextValue = {
  items: ShoppingBagItem[];
  count: number;
  subtotalCents: number;
  ready: boolean;
  addItem: (item: NewShoppingBagItem, validation: BagValidation) => AddShoppingBagResult;
  setQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  clear: () => void;
};

const ShoppingBagContext = createContext<ShoppingBagContextValue | null>(null);

type ShoppingBagSnapshot = { items: ShoppingBagItem[]; ready: boolean };
const serverSnapshot: ShoppingBagSnapshot = { items: [], ready: false };
let shoppingBagSnapshot = serverSnapshot;
const listeners = new Set<() => void>();
let storageRestored = false;

function emitShoppingBagSnapshot(items: ShoppingBagItem[], ready = shoppingBagSnapshot.ready) {
  shoppingBagSnapshot = { items, ready };
  if (ready) {
    try {
      window.localStorage.setItem(SHOPPING_BAG_STORAGE_KEY, serializeShoppingBag(items));
    } catch {
      // Keep the in-memory bag usable when browser storage is unavailable or full.
    }
  }
  listeners.forEach((listener) => listener());
}

function restoreFromBrowserStorage() {
  if (storageRestored || typeof window === "undefined") return;
  storageRestored = true;
  let restored: ShoppingBagItem[] = [];
  try {
    restored = restoreShoppingBag(window.localStorage.getItem(SHOPPING_BAG_STORAGE_KEY));
  } catch {
    restored = [];
  }
  shoppingBagSnapshot = { items: restored, ready: true };
  listeners.forEach((listener) => listener());
}

function subscribeToShoppingBag(listener: () => void) {
  listeners.add(listener);
  restoreFromBrowserStorage();
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== SHOPPING_BAG_STORAGE_KEY && event.key !== null) return;
    const restored = restoreShoppingBag(event.newValue);
    shoppingBagSnapshot = { items: restored, ready: true };
    listeners.forEach((notify) => notify());
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getShoppingBagSnapshot() {
  return shoppingBagSnapshot;
}

function getServerShoppingBagSnapshot() {
  return serverSnapshot;
}

export function ShoppingBagProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeToShoppingBag,
    getShoppingBagSnapshot,
    getServerShoppingBagSnapshot,
  );
  const { items, ready } = snapshot;

  const addItem = useCallback((item: NewShoppingBagItem, validation: BagValidation) => {
    const result = addShoppingBagItem(shoppingBagSnapshot.items, item, validation);
    if (result.ok) emitShoppingBagSnapshot(result.items);
    return result;
  }, []);

  const setQuantity = useCallback((variantId: string, quantity: number) => {
    emitShoppingBagSnapshot(setShoppingBagQuantity(shoppingBagSnapshot.items, variantId, quantity));
  }, []);

  const removeItem = useCallback((variantId: string) => {
    emitShoppingBagSnapshot(removeShoppingBagItem(shoppingBagSnapshot.items, variantId));
  }, []);

  const clear = useCallback(() => {
    emitShoppingBagSnapshot(clearShoppingBag());
  }, []);

  const value = useMemo<ShoppingBagContextValue>(() => ({
    items,
    count: items.reduce((total, item) => total + item.quantity, 0),
    subtotalCents: calculateShoppingBagSubtotalCents(items),
    ready,
    addItem,
    setQuantity,
    removeItem,
    clear,
  }), [items, ready, addItem, setQuantity, removeItem, clear]);

  return <ShoppingBagContext.Provider value={value}>{children}</ShoppingBagContext.Provider>;
}

export function useShoppingBag(): ShoppingBagContextValue {
  const value = useContext(ShoppingBagContext);
  if (!value) throw new Error("useShoppingBag must be used inside ShoppingBagProvider.");
  return value;
}
