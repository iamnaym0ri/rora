// Currency and cost formatting for the intelligence economics surface.
//
// src/lib/format.js has 22 formatters and none of them is monetary, which is
// why this exists. AI spend is unusual: a single call can cost a fraction of a
// cent while a month costs tens of dollars, and rounding the small end to
// $0.00 makes a real charge look free — the same failure the ledger refuses at
// the database level.

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const USD_PRECISE = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 6,
});

/**
 * @param {number|string|null} amount
 * @param {{ currency?: string, precise?: boolean }} [opts]
 */
export function formatMoney(amount, { currency = "USD", precise = false } = {}) {
  if (amount === null || amount === undefined || amount === "") return "—";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  if (currency !== "USD") return `${n.toFixed(precise ? 6 : 2)} ${currency}`;
  // A non-zero amount must never render as $0.00. Showing "<$0.01" is honest;
  // showing nothing is how a real cost disappears from a spend report.
  if (n > 0 && n < 0.01 && !precise) return "<$0.01";
  return (precise ? USD_PRECISE : USD).format(n);
}

/** Cost per unit, always precise — these are routinely sub-cent. */
export function formatUnitCost(amount, currency = "USD") {
  return formatMoney(amount, { currency, precise: true });
}

export function formatTokens(n) {
  if (n === null || n === undefined) return "—";
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

export function formatMs(ms) {
  if (ms === null || ms === undefined) return "—";
  const v = Number(ms);
  if (!Number.isFinite(v)) return "—";
  return v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`;
}
