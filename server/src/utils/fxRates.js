const DEFAULT_INR_PER_UNIT = {
  INR: 1,
  USD: 84.5,
  EUR: 91.2,
  GBP: 106.8,
  AED: 23.0,
  THB: 2.45,
  SGD: 63.0,
  JPY: 0.56,
};

export const SUPPORTED_CURRENCIES = Object.keys(DEFAULT_INR_PER_UNIT);

let cachedRates = { ...DEFAULT_INR_PER_UNIT };
let lastFetchedAt = 0;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export const getFxRates = async () => {
  if (Date.now() - lastFetchedAt < SIX_HOURS_MS && lastFetchedAt > 0) {
    return { base: "INR", rates: cachedRates, source: "cache" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch("https://open.er-api.com/v6/latest/INR", {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      if (json?.rates) {
        const nextRates = { INR: 1 };
        for (const code of SUPPORTED_CURRENCIES) {
          if (code === "INR") continue;
          const perInr = Number(json.rates[code]);
          if (perInr > 0) {
            nextRates[code] = Number((1 / perInr).toFixed(4));
          } else {
            nextRates[code] = DEFAULT_INR_PER_UNIT[code];
          }
        }
        cachedRates = nextRates;
        lastFetchedAt = Date.now();
        return { base: "INR", rates: cachedRates, source: "live" };
      }
    }
  } catch {
    // Offline or timeout: keep reliable fallback rates
  }

  return { base: "INR", rates: cachedRates, source: "fallback" };
};

/**
 * Converts integer minor units (cents/fils/paise) of currencyCode into integer INR paise.
 */
export const convertMinorUnitsToINRPaise = (originalMinorUnits, currencyCode, rates = cachedRates) => {
  const code = String(currencyCode || "INR").toUpperCase();
  if (code === "INR") return originalMinorUnits;
  const rate = Number(rates[code] || DEFAULT_INR_PER_UNIT[code] || 1);
  return Math.max(1, Math.round(originalMinorUnits * rate));
};
