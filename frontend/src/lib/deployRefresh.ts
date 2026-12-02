/**
 * Automatic zero-Ctrl+R deploy refresher.
 *
 * After every deploy, hashed Vite assets and /build-id.json change.
 * This watcher:
 *  1. Strips any temporary ?_v=<buildId> cache-buster cleanly on boot.
 *  2. Checks /build-id.json (no-store) immediately on boot, on bfcache pageshow,
 *     tab visibility/focus, online reconnect, SPA navigation, and every 30s.
 *  3. Clears CacheStorage + unregisters stale Service Workers before doing a
 *     cache-busting navigation (?_v=<newId>) that bypasses Browser, Cloudflare,
 *     LiteSpeed, and reverse-proxy HTML caches without looping.
 *  4. Recovers automatically from Vite lazy-chunk preload & dynamic import 404s.
 */
declare const __APP_BUILD_ID__: string;

const STORAGE_KEY = "roots_app_build_id";
const RELOADED_BUILD_KEY = "roots_reloaded_build_id";
const CHUNK_RELOAD_KEY = "roots_chunk_reload_ts";
const MIN_CHECK_GAP_MS = 4_000;

let reloading = false;
let lastCheckAt = 0;

function cleanCacheBustParamFromUrl(): void {
  try {
    if (typeof window === "undefined" || !window.location?.search) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("_v")) return;
    url.searchParams.delete("_v");
    const clean = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", clean || "/");
  } catch {
    // ignore URL manipulation errors
  }
}

async function fetchRemoteBuildId(): Promise<string | null> {
  try {
    const res = await fetch(`/build-id.json?_=${Date.now()}`, {
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data?.id === "string" && data.id.trim() ? data.id.trim() : null;
  } catch {
    return null;
  }
}

async function clearStaleClientCaches(): Promise<void> {
  try {
    localStorage.removeItem("roots-egypt-query-cache");
    localStorage.removeItem("roots-tunisia-query-cache");
  } catch {
    // ignore storage errors
  }

  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore CacheStorage errors
  }

  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {
    // ignore SW errors
  }
}

async function triggerCleanReload(newId?: string): Promise<void> {
  if (reloading) return;
  const targetId = newId || String(Date.now());

  // Prevent infinite reload loops if a misconfigured proxy keeps serving old HTML.
  try {
    const prevRaw = sessionStorage.getItem(RELOADED_BUILD_KEY);
    if (prevRaw) {
      const [prevId, prevTs] = prevRaw.split("|");
      if (prevId === targetId && Date.now() - Number(prevTs || 0) < 30_000) {
        return;
      }
    }
    sessionStorage.setItem(RELOADED_BUILD_KEY, `${targetId}|${Date.now()}`);
    if (newId) sessionStorage.setItem(STORAGE_KEY, newId);
  } catch {
    // ignore storage errors
  }

  reloading = true;
  await clearStaleClientCaches();

  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_v", targetId);
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

function isDynamicImportChunkError(reason: unknown): boolean {
  const msg = String(
    (reason as { message?: string })?.message || reason || ""
  ).toLowerCase();
  return (
    msg.includes("failed to fetch dynamically imported module") ||
    msg.includes("importing a module script failed") ||
    msg.includes("error loading dynamically imported module") ||
    msg.includes("loading chunk") ||
    msg.includes("loading css chunk")
  );
}

export function startDeployRefreshWatcher(): void {
  if (typeof window === "undefined") return;
  cleanCacheBustParamFromUrl();

  const localId = typeof __APP_BUILD_ID__ !== "undefined" ? String(__APP_BUILD_ID__ || "").trim() : "";

  const check = async (force = false) => {
    if (reloading || (typeof document !== "undefined" && document.hidden)) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < MIN_CHECK_GAP_MS) return;
    lastCheckAt = now;

    const remote = await fetchRemoteBuildId();
    if (!remote) return;

    const stored = (() => {
      try {
        return sessionStorage.getItem(STORAGE_KEY);
      } catch {
        return null;
      }
    })();

    if (!stored) {
      try {
        sessionStorage.setItem(STORAGE_KEY, remote);
      } catch {
        // ignore
      }
      if (localId && localId !== remote) {
        await triggerCleanReload(remote);
      }
      return;
    }

    if (stored !== remote || (localId && localId !== remote)) {
      await triggerCleanReload(remote);
    }
  };

  const recoverFromChunkError = () => {
    try {
      const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
      if (Date.now() - last > 10_000) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        void triggerCleanReload();
      }
    } catch {
      void triggerCleanReload();
    }
  };

  // Auto-recover if a lazy-loaded JS/CSS chunk 404s after a new deploy
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    recoverFromChunkError();
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (isDynamicImportChunkError(event.reason)) {
      event.preventDefault();
      recoverFromChunkError();
    }
  });

  // Check immediately on boot (no artificial 1s delay)
  void check(true);

  // Periodic background check every 30s when visible
  window.setInterval(() => {
    void check(false);
  }, 30_000);

  // Detect browser bfcache restores (Back/Forward) and tab switches immediately
  window.addEventListener("pageshow", (event) => {
    void check(Boolean((event as PageTransitionEvent).persisted));
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void check(true);
  });
  window.addEventListener("focus", () => {
    void check(false);
  });
  window.addEventListener("online", () => {
    void check(true);
  });
  window.addEventListener("popstate", () => {
    void check(false);
  });
}
