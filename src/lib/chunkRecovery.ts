const RELOAD_STORAGE_KEY = "velodealer:chunk-reload";
const RELOAD_INTERVAL_MS = 60_000;

export type ChunkReloadAttempt = {
  url: string;
  at: number;
};

/** Matches the browser errors produced when an old deployment's lazy chunk disappears. */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const normalised = message.toLowerCase();

  return (
    normalised.includes("failed to fetch dynamically imported module") ||
    normalised.includes("error loading dynamically imported module") ||
    normalised.includes("importing a module script failed") ||
    normalised.includes("loading chunk") ||
    (normalised.includes("load failed") && normalised.includes("module"))
  );
}

/** Allow one automatic refresh per URL each minute, preventing a stale-cache reload loop. */
export function shouldAttemptChunkReload(
  previous: ChunkReloadAttempt | null,
  url: string,
  now: number,
): boolean {
  if (!previous || previous.url !== url) return true;
  if (!Number.isFinite(previous.at)) return true;
  return now >= previous.at && now - previous.at >= RELOAD_INTERVAL_MS;
}

function readPreviousAttempt(): ChunkReloadAttempt | null {
  try {
    const saved = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
    return saved ? (JSON.parse(saved) as ChunkReloadAttempt) : null;
  } catch {
    return null;
  }
}

export function attemptChunkReload(): boolean {
  const url = window.location.href;
  const now = Date.now();
  if (!shouldAttemptChunkReload(readPreviousAttempt(), url, now)) return false;

  try {
    window.sessionStorage.setItem(
      RELOAD_STORAGE_KEY,
      JSON.stringify({ url, at: now } satisfies ChunkReloadAttempt),
    );
  } catch {
    // A blocked session store must not prevent recovery from an old deployment.
  }
  window.location.reload();
  return true;
}

/** Vite emits this when a lazy route's files no longer match the open index.html. */
export function installChunkReloadHandler() {
  window.addEventListener("vite:preloadError", () => {
    attemptChunkReload();
  });
}
