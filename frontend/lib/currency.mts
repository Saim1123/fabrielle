const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const wholeUsdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const unverifiedAmountFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats product prices stored as decimal strings/numbers using Fabrielle's USD convention. */
export function formatUsd(value: number | string | null | undefined): string {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
    return "—";
  }

  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? usdFormatter.format(amount) : "—";
}

/** Formats a stored number without assigning a currency when its legacy unit is unknown. */
export function formatUnverifiedAmount(value: number | string | null | undefined): string {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
    return "—";
  }

  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? unverifiedAmountFormatter.format(amount) : "—";
}

/** Formats integer cents without converting through a floating point decimal. */
export function formatUsdCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) return "—";

  const absoluteCents = Math.abs(cents);
  const wholeDollars = Math.floor(absoluteCents / 100);
  const fractionalCents = String(absoluteCents % 100).padStart(2, "0");
  const sign = cents < 0 ? "-" : "";

  return `${sign}${wholeUsdFormatter.format(wholeDollars)}.${fractionalCents}`;
}
