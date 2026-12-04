/** Turn long viem / RPC / wallet errors into short human lines. */
export function humanError(err: unknown, fallback = "Something went wrong"): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : fallback;
  const lower = raw.toLowerCase();

  if (lower.includes("user rejected") || lower.includes("rejected the request") || lower.includes("denied transaction")) {
    return "You cancelled the wallet request.";
  }
  if (lower.includes("insufficient funds") || lower.includes("exceeds the balance")) {
    return "Not enough Sepolia ETH for gas. Wait for the system wallet top-up, or fund the sponsor.";
  }
  if (lower.includes("network") && (lower.includes("changed") || lower.includes("mismatch"))) {
    return "Wrong network — switch to Sepolia.";
  }
  if (lower.includes("no browser wallet") || lower.includes("no ethereum")) {
    return "No system wallet yet. Open the cabinet and start encrypted play to create one.";
  }
  if (lower.includes("pooker_deployer") || lower.includes("gas sponsor")) {
    return "Gas sponsor is not ready. Try again in a moment.";
  }
  if (lower.includes("set next_public_pooker") || lower.includes("pooker address")) {
    return "On-chain play is not configured yet.";
  }
  if (lower.includes("no opponent move") || lower.includes("peek yet")) {
    return "Wait for them to move before Peek.";
  }
  if (lower.includes("peek already") || lower.includes("glimpse already")) {
    return "Peek is already on.";
  }
  if (lower.includes("illegal move") || lower.includes("wrong turn")) {
    return "That move isn’t allowed right now.";
  }
  if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("fetch failed")) {
    return "Network hiccup — check your connection and try again.";
  }
  if (lower.includes("timeout") || lower.includes("timed out")) {
    return "Request timed out. Try again.";
  }

  // Strip viem dump: keep first sentence / short clause
  const firstLine = raw.split("\n")[0] ?? raw;
  const cut = firstLine.split("Request Arguments:")[0]?.split("Contract Call:")[0]?.split("Docs:")[0]?.trim() ?? firstLine;
  const cleaned = cut.replace(/^Details:\s*/i, "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= 96) return cleaned || fallback;
  return `${cleaned.slice(0, 93)}…`;
}
