// Starts the Dispatcher inside the Next.js server process (no extra compose service).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startDispatcher } = await import("./lib/dispatcher");
    startDispatcher();
  }
}
