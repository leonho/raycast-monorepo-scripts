import { useCachedPromise } from "@raycast/utils";
import { getPreferenceValues, showToast, Toast } from "@raycast/api";
import { getWorkspaces } from "../lib/cache";
import { detectPackageManager } from "../lib/package-managers";
import type { Workspace, PackageManager, Script } from "../lib/types";

interface Preferences {
  packageManager: PackageManager | "auto";
  showRootScripts: boolean;
}

interface UseWorkspacesResult {
  workspaces: Workspace[];
  scripts: Script[];
  packageManager: PackageManager;
  isLoading: boolean;
  error: Error | undefined;
  revalidate: () => void;
}

/**
 * Hook to fetch and cache workspace data for a specific project.
 *
 * ★ Insight ─────────────────────────────────────
 * - Uses Raycast's useCachedPromise for built-in caching and loading states
 * - Flattens scripts from all workspaces for easy filtering
 * - Detects package manager on first load, then uses cached value
 * - Now accepts projectRoot as parameter to support multi-project
 * ─────────────────────────────────────────────────
 */
export function useWorkspaces(
  projectRoot: string | null,
  forceRefresh = false,
): UseWorkspacesResult {
  const preferences = getPreferenceValues<Preferences>();
  const { packageManager: preferredManager, showRootScripts } = preferences;

  // Detect package manager (only if we have a project)
  const manager = projectRoot
    ? detectPackageManager(projectRoot, preferredManager).packageManager
    : "pnpm";

  const { data, isLoading, error, revalidate } = useCachedPromise(
    async (
      root: string | null,
      pm: PackageManager,
      includeRoot: boolean,
      refresh: boolean,
    ) => {
      if (!root) return [];

      const result = await getWorkspaces(root, pm, includeRoot, refresh);

      if (!result.fromCache) {
        await showToast({
          style: Toast.Style.Success,
          title: "Workspaces refreshed",
          message: `Found ${result.workspaces.length} workspaces`,
        });
      }

      return result.workspaces;
    },
    [projectRoot, manager, showRootScripts, forceRefresh],
    {
      keepPreviousData: true,
    },
  );

  // Flatten all scripts from all workspaces
  const scripts: Script[] = data?.flatMap((w) => w.scripts) || [];

  return {
    workspaces: data || [],
    scripts,
    packageManager: manager,
    isLoading,
    error,
    revalidate: () => revalidate(),
  };
}
