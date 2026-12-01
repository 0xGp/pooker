import { workerTick } from "./cc-matchmaking";
import { ensureDevWallet } from "./cc-identity";
import { getDb } from "./db";

/**
 * Ciphercheck backend worker: keeps matchmaking alive and ensures the house/CPU wallet exists.
 * Run: `pnpm --filter @skill-arena/web worker`
 */
export function startCcWorker(
  intervalMs = 750,
  opts: { keepAlive?: boolean } = {},
): { stop: () => void } {
  getDb();
  ensureDevWallet();
  const timer = setInterval(() => {
    try {
      workerTick();
    } catch (err) {
      console.error("[cc-worker]", err);
    }
  }, intervalMs);
  // Unref only for embedded/tests so the host can exit. CLI must keep the handle.
  if (!opts.keepAlive && typeof timer.unref === "function") timer.unref();
  return {
    stop: () => clearInterval(timer),
  };
}

/** Sync CLI entry — no top-level await (tsx exits 13 on unsettled await). */
export function runCcWorkerMain(): void {
  console.log("[cc-worker] starting matchmaking loop");
  getDb();
  const dev = ensureDevWallet();
  console.log(`[cc-worker] house wallet ${dev.address} (${dev.displayName})`);
  const { stop } = startCcWorker(750, { keepAlive: true });
  const shutdown = () => {
    stop();
    console.log("[cc-worker] stopped");
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
