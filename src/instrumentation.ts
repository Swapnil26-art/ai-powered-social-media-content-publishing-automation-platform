/**
 * Next.js instrumentation hook.
 *
 * Starts the local reconciliation loop when the zero-infrastructure "inline"
 * queue driver is active, so scheduled posts and retry backoffs are delivered
 * without Redis or a separate worker process. In production you should run the
 * QStash driver or the BullMQ worker; the sweeper endpoint remains available
 * as a safety net either way.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if ((process.env.QUEUE_DRIVER ?? "inline") !== "inline") return;

  const globalState = globalThis as typeof globalThis & {
    __cadenceSweeper?: ReturnType<typeof setInterval>;
  };
  if (globalState.__cadenceSweeper) return;

  const { reclaimStaleJobs, runDueJobs } = await import("./lib/jobs/service");

  globalState.__cadenceSweeper = setInterval(async () => {
    try {
      await reclaimStaleJobs();
      await runDueJobs(5);
    } catch (error) {
      console.error("[sweeper] tick failed", error);
    }
  }, 3_000);

  console.log("[cadence] inline job sweeper started (3s interval)");
}
