import { useCachedPromise } from "@raycast/utils";
import { getPreferenceValues, showToast, Toast } from "@raycast/api";
import { getWorkspaces } from "../lib/cache";
import { detectPackageManager } from "../lib/package-managers";
import type { Workspace, PackageManager, Script } from "../lib/types";

interface Preferences {
  projectRoot: string;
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
 * Hook to fetch and cache workspace data.
 *
 * ★ Insight ─────────────────────────────────────
 * - Uses Raycast's useCachedPromise for built-in caching and loading states
 * - Flattens scripts from all workspaces for easy filtering
 * - Detects package manager on first load, then uses cached value
 * ─────────────────────────────────────────────────
 */
export function useWorkspaces(forceRefresh = false): UseWorkspacesResult {
  const preferences = getPreferenceValues<Preferences>();
  const { projectRoot, packageManager: preferredManager, showRootScripts } = preferences;

  // Detect package manager
  const detected = detectPackageManager(projectRoot, preferredManager);
  const manager = detected.packageManager;

  const {
    data,
    isLoading,
    error,
    revalidate,
  } = useCachedPromise(
    async (root: string, pm: PackageManager, includeRoot: boolean, refresh: boolean) => {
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
    }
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
