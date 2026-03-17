import { api } from "./api.js";

const DEFAULT_TIERS = ["mod", "admin", "root"];

function sortByTier(accounts = []) {
  const tierRank = new Map([
    ["root", 0],
    ["admin", 1],
    ["mod", 2],
  ]);

  return [...accounts].sort((left, right) => {
    const rankDiff = (tierRank.get(left?.tier) ?? 99) - (tierRank.get(right?.tier) ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return String(left?.username || "").localeCompare(String(right?.username || ""));
  });
}

export async function loadAccountDirectory(tiers = DEFAULT_TIERS) {
  const uniqueTiers = Array.from(new Set((tiers || []).filter(Boolean)));
  const payloads = await Promise.all(
    uniqueTiers.map((tier) => api.get("/accounts", { query: { tier } }).catch(() => ({ accounts: [] }))),
  );

  const accounts = sortByTier(
    payloads.flatMap((payload) => (Array.isArray(payload?.accounts) ? payload.accounts : [])),
  );

  const byId = new Map();
  accounts.forEach((account) => {
    byId.set(account.id, account);
  });

  return {
    accounts,
    byId,
  };
}

export function getAccountName(accountId, accountMap, fallback = "Unknown") {
  if (!accountId) return fallback;
  return accountMap?.get(accountId)?.username || fallback;
}
