import { LocalStorage } from "@raycast/api";
import type { CachedData, PackageManager, Workspace } from "./types";
import { scanWorkspaces, getPackageJsonChecksums, isCacheValid } from "./workspace-scanner";

const CACHE_KEY = "monorepo-scripts-cache";

/**
 * Load cached workspace data from LocalStorage.
 */
export async function loadCache(): Promise<CachedData | null> {
  const cached = await LocalStorage.getItem<string>(CACHE_KEY);
  if (!cached) {
    return null;
  }

  try {
    return JSON.parse(cached) as CachedData;
  } catch {
    return null;
  }
}

/**
 * Save workspace data to LocalStorage.
 */
export async function saveCache(data: CachedData): Promise<void> {
  await LocalStorage.setItem(CACHE_KEY, JSON.stringify(data));
}

/**
 * Clear the cache.
 */
export async function clearCache(): Promise<void> {
  await LocalStorage.removeItem(CACHE_KEY);
}

/**
 * Get workspaces, using cache if valid, otherwise scan fresh.
 *
 * ★ Insight ─────────────────────────────────────
 * - Cache invalidation is based on mtime of key files (package.json, pnpm-workspace.yaml)
 * - This provides a good balance between freshness and performance
 * - Full re-scan only happens when config files change or user forces refresh
 * ─────────────────────────────────────────────────
 */
export async function getWorkspaces(
  projectRoot: string,
  manager: PackageManager,
  includeRoot: boolean,
  forceRefresh = false
): Promise<{ workspaces: Workspace[]; fromCache: boolean }> {
  // Try to use cache
  if (!forceRefresh) {
    const cache = await loadCache();
    if (cache && isCacheValid(cache, projectRoot, manager)) {
      // Filter out root if not requested
      const workspaces = includeRoot
        ? cache.workspaces
        : cache.workspaces.filter((w) => w.category !== "root");

      return { workspaces, fromCache: true };
    }
  }

  // Scan fresh
  const workspaces = await scanWorkspaces(projectRoot, manager, includeRoot);
  const checksums = await getPackageJsonChecksums(projectRoot, workspaces);

  const cacheData: CachedData = {
    projectRoot,
    packageManager: manager,
    workspaces,
    lastUpdated: Date.now(),
    checksums,
  };

  await saveCache(cacheData);

  return { workspaces, fromCache: false };
}
