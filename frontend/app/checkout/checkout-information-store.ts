"use client";

import { useSyncExternalStore } from "react";

import {
  CHECKOUT_INFORMATION_STORAGE_KEY,
  EMPTY_CHECKOUT_INFORMATION,
  restoreCheckoutInformation,
  serializeCheckoutInformation,
  type CheckoutInformationDraft,
} from "@/lib/checkout.mts";

type CheckoutInformationSnapshot = { information: CheckoutInformationDraft; ready: boolean };
const serverSnapshot: CheckoutInformationSnapshot = {
  information: EMPTY_CHECKOUT_INFORMATION,
  ready: false,
};
let snapshot = serverSnapshot;
let restored = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function restoreFromStorage() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  try {
    snapshot = { information: restoreCheckoutInformation(window.sessionStorage.getItem(CHECKOUT_INFORMATION_STORAGE_KEY)), ready: true };
  } catch {
    snapshot = { information: EMPTY_CHECKOUT_INFORMATION, ready: true };
  }
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  restoreFromStorage();
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return serverSnapshot;
}

export function updateCheckoutInformation(patch: Partial<CheckoutInformationDraft>) {
  const information = { ...snapshot.information, ...patch };
  snapshot = { information, ready: true };
  try {
    window.sessionStorage.setItem(
      CHECKOUT_INFORMATION_STORAGE_KEY,
      serializeCheckoutInformation(information),
    );
  } catch {
    // Keep the current form usable when session storage is unavailable or full.
  }
  notify();
}

export function useCheckoutInformation() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
