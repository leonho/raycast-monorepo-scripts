import { LocalStorage } from "@raycast/api";
import type { CachedData, PackageManager, Workspace } from "./types";
import {
  scanWorkspaces,
  getPackageJsonChecksums,
  isCacheValid,
} from "./workspace-scanner";

/**
 * Generate a cache key scoped to a specific project.
 * This allows each project to have its own cached workspace data.
 */
function getCacheKey(projectPath: string): string {
  // Use a hash-like key based on the path to avoid special characters
  const sanitized = projectPath.replace(/[^a-zA-Z0-9]/g, "_");
  return `monorepo-cache-${sanitized}`;
}

/**
 * Load cached workspace data from LocalStorage for a specific project.
 */
export async function loadCache(
  projectPath: string,
): Promise<CachedData | null> {
  const cacheKey = getCacheKey(projectPath);
  const cached = await LocalStorage.getItem<string>(cacheKey);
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
 * Save workspace data to LocalStorage for a specific project.
 */
export async function saveCache(
  projectPath: string,
  data: CachedData,
): Promise<void> {
  const cacheKey = getCacheKey(projectPath);
  await LocalStorage.setItem(cacheKey, JSON.stringify(data));
}

/**
 * Clear the cache for a specific project.
 */
export async function clearCache(projectPath: string): Promise<void> {
  const cacheKey = getCacheKey(projectPath);
  await LocalStorage.removeItem(cacheKey);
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
  forceRefresh = false,
): Promise<{ workspaces: Workspace[]; fromCache: boolean }> {
  // Try to use cache
  if (!forceRefresh) {
    const cache = await loadCache(projectRoot);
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

  await saveCache(projectRoot, cacheData);

  return { workspaces, fromCache: false };
}
