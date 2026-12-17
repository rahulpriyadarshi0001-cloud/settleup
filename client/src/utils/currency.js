const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats integer paise into Indian Rupee string (e.g., 10050 -> "₹100.50").
 */
export const formatPaiseToINR = (paise) => {
  const safePaise = Number.isFinite(Number(paise)) ? Number(paise) : 0;
  return inrFormatter.format(safePaise / 100);
};

/**
 * Parses a decimal rupee input string into integer paise without floating-point drift.
 * Example: "19.99" -> 1999, "100" -> 10000, "12.5" -> 1250. Returns null if invalid.
 */
export const rupeesToPaise = (value) => {
  const str = String(value ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    return null;
  }
  const [rupeesPart, paisePart = ""] = str.split(".");
  const paddedPaise = paisePart.padEnd(2, "0");
  return Number(rupeesPart) * 100 + Number(paddedPaise);
};

export const paiseToRupeeInput = (paise) => {
  const safe = Number.isFinite(Number(paise)) ? Math.abs(Number(paise)) : 0;
  return (safe / 100).toFixed(2);
};
